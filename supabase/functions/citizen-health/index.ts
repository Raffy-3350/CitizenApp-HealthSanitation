import {
  CitizenHealthRepository,
  handleCitizenHealthRequest,
  VerifiedCitizenIdentity,
} from './logic.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

function createSupabaseRestRepo(supabaseUrl: string, serviceRoleKey: string): CitizenHealthRepository {
  const restBase = `${supabaseUrl.replace(/\/+$/, '')}/rest/v1`;
  const baseHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  async function selectRows(table: string, query: string): Promise<any[]> {
    const res = await fetch(`${restBase}/${table}?${query}`, {
      method: 'GET',
      headers: baseHeaders,
    });
    if (!res.ok) return [];
    const data = await res.json().catch(() => []);
    return Array.isArray(data) ? data : [];
  }

  async function insertRow(table: string, payload: Record<string, any>): Promise<any> {
    const res = await fetch(`${restBase}/${table}`, {
      method: 'POST',
      headers: { ...baseHeaders, Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.message || `Failed to insert into ${table}`);
    }
    return Array.isArray(data) ? data[0] : data;
  }

  return {
    async listOwnedRecords(citizenUserId: number) {
      const id = encodeURIComponent(String(citizenUserId));
      const [appointments, permits, serviceRequests, children, reports] = await Promise.all([
        selectRows('appointments', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('permits', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('service_requests', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('children', `citizen_user_id=eq.${id}&select=id`),
        selectRows('surveillance_intel_queue', `citizen_user_id=eq.${id}&order=created_at.desc`),
      ]);

      let immunizations: any[] = [];
      if (children.length > 0) {
        const childIds = children.map((c: any) => c.id).filter(Boolean).join(',');
        if (childIds) {
          immunizations = await selectRows(
            'immunizations',
            `child_id=in.(${childIds})&order=date_administered.desc`
          );
        }
      }

      return { appointments, permits, serviceRequests, immunizations, reports };
    },

    async findOrCreatePatient(citizen: VerifiedCitizenIdentity) {
      const existing = await selectRows(
        'patients',
        `citizen_user_id=eq.${encodeURIComponent(String(citizen.citizen_user_id))}&select=id&limit=1`
      );
      if (existing.length > 0 && existing[0]?.id) {
        return Number(existing[0].id);
      }

      const created = await insertRow('patients', {
        patient_id: `PAT-CTZ-${citizen.citizen_user_id}`,
        citizen_user_id: citizen.citizen_user_id,
        first_name: citizen.first_name,
        last_name: citizen.last_name,
        birth_date: citizen.birth_date,
        gender: citizen.gender,
        contact: citizen.phone,
        email: citizen.email || null,
        address: citizen.address,
        barangay: citizen.barangay,
        registration_date: new Date().toISOString().slice(0, 10),
        status: 'active',
      });
      return Number(created.id);
    },

    async findDefaultActiveEmployeeId() {
      const rows = await selectRows('employees', 'select=id&order=id.asc&limit=1');
      return rows.length > 0 && rows[0]?.id ? Number(rows[0].id) : null;
    },

    createAppointment: (row) => insertRow('appointments', row),
    createPermit: (row) => insertRow('permits', row),
    createServiceRequest: (row) => insertRow('service_requests', row),
    createFiledReport: (row) => insertRow('surveillance_intel_queue', row),
  };
}

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const civentralApiBaseUrl =
    Deno.env.get('CIVENTRAL_API_BASE_URL') || 'https://civentral.tech/api/citizen';
  const civentralCitizenApiUrl =
    Deno.env.get('CIVENTRAL_CITIZEN_API_URL') || 'https://api-citizen.civentral.tech/api/citizen';

  const repo = createSupabaseRestRepo(supabaseUrl, serviceRoleKey);
  return handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl,
    civentralCitizenApiUrl,
  });
});
