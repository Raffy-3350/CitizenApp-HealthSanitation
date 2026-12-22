import {
  CitizenHealthRepository,
  handleCitizenHealthRequest,
  VerifiedCitizenIdentity,
} from './logic.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

function createSupabaseRestRepo(
  supabaseUrl: string,
  serviceRoleKey: string,
  dbEncryptionKey?: string
): CitizenHealthRepository {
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
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Supabase SELECT ${table} failed (HTTP ${res.status}): ${errText}`);
    }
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
      throw new Error(data?.message || `Failed to insert into ${table} (HTTP ${res.status})`);
    }
    return Array.isArray(data) ? data[0] : data;
  }

  async function encryptPii(plaintext: string | null | undefined): Promise<string | null> {
    if (!plaintext) return null;
    if (!dbEncryptionKey) {
      throw new Error('DB_ENCRYPTION_KEY is required; refusing to write plaintext PII.');
    }
    const res = await fetch(`${restBase}/rpc/pgp_encrypt_val`, {
      method: 'POST',
      headers: baseHeaders,
      body: JSON.stringify({ plaintext, secret_key: dbEncryptionKey }),
    });
    if (!res.ok) {
      throw new Error(`Failed to encrypt PII column via pgp_encrypt_val (HTTP ${res.status})`);
    }
    return await res.json();
  }

  return {
    async listOwnedRecords(citizenUserId: number) {
      const id = encodeURIComponent(String(citizenUserId));
      const [appointments, permits, serviceRequests, children, patients, reports] = await Promise.all([
        selectRows('appointments', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('permits', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('service_requests', `citizen_user_id=eq.${id}&order=created_at.desc`),
        selectRows('children', `citizen_user_id=eq.${id}&select=id`),
        selectRows('patients', `citizen_user_id=eq.${id}&select=id`).catch(() => []),
        selectRows('surveillance_cases', `citizen_user_id=eq.${id}&order=created_at.desc`),
      ]);

      const childIds = children.map((c: any) => c.id).filter(Boolean).join(',');
      const patientIds = patients.map((p: any) => p.id).filter(Boolean).join(',');
      const [childImms, patientImms] = await Promise.all([
        childIds
          ? selectRows('immunizations', `child_id=in.(${childIds})&order=date_administered.desc`).catch(() => [])
          : Promise.resolve([]),
        patientIds
          ? selectRows('immunizations', `patient_id=in.(${patientIds})&order=date_administered.desc`).catch(() => [])
          : Promise.resolve([]),
      ]);
      const seenImm = new Set<string>();
      const immunizations = [...childImms, ...patientImms].filter((r: any) => {
        const key = String(r?.id ?? '');
        if (!key || seenImm.has(key)) return false;
        seenImm.add(key);
        return true;
      });

      let wastewaterInvoices: any[] = [];
      let maintenanceRecords: any[] = [];
      if (serviceRequests.length > 0) {
        const reqIds = serviceRequests
          .map((sr: any) => sr.request_id)
          .filter(Boolean)
          .map((code: string) => encodeURIComponent(code))
          .join(',');
        if (reqIds) {
          const orNotesFilter = serviceRequests
            .map((sr: any) => String(sr.request_id || '').trim())
            .filter(Boolean)
            .map((code: string) => `service_id.eq.${encodeURIComponent(code)},notes.ilike.*${encodeURIComponent(code)}*`)
            .join(',');
          [wastewaterInvoices, maintenanceRecords] = await Promise.all([
            selectRows(
              'wastewater_invoices',
              `service_request_id=in.(${reqIds})&order=created_at.desc`
            ).catch(() => []),
            selectRows(
              'maintenance_records',
              `or=(${orNotesFilter})&order=scheduled_date.desc&limit=50`
            ).catch(() => []),
          ]);
        }
      }

      return {
        appointments,
        permits,
        serviceRequests,
        wastewaterInvoices,
        maintenanceRecords,
        immunizations,
        reports,
      };
    },

    async listOwnedWellness(citizenUserId: number) {
      const id = encodeURIComponent(String(citizenUserId));
      const [children, patients, announcements] = await Promise.all([
        selectRows(
          'children',
          `citizen_user_id=eq.${id}&select=id,first_name,last_name,birth_date,gender,vaccine_compliance,nutrition_status&order=id.desc`
        ).catch(() => []),
        selectRows('patients', `citizen_user_id=eq.${id}&select=id`).catch(() => []),
        selectRows(
          'announcements',
          'is_active=eq.true&select=id,title,body,category,created_at&order=id.desc&limit=20'
        ).catch(() => []),
      ]);

      const childIds = children.map((c: any) => c.id).filter(Boolean).join(',');
      const patientIds = patients.map((p: any) => p.id).filter(Boolean).join(',');

      const [childImms, patientImms, childNutr, patientNutr, growthMeasurements] = await Promise.all([
        childIds
          ? selectRows('immunizations', `child_id=in.(${childIds})&order=date_administered.desc`).catch(() => [])
          : Promise.resolve([]),
        patientIds
          ? selectRows('immunizations', `patient_id=in.(${patientIds})&order=date_administered.desc`).catch(() => [])
          : Promise.resolve([]),
        childIds
          ? selectRows('nutrition_assessments', `child_id=in.(${childIds})&order=assessment_date.desc`).catch(() => [])
          : Promise.resolve([]),
        patientIds
          ? selectRows('nutrition_assessments', `patient_id=in.(${patientIds})&order=assessment_date.desc`).catch(() => [])
          : Promise.resolve([]),
        childIds
          ? selectRows('growth_measurements', `child_id=in.(${childIds})&order=measurement_date.desc`).catch(() => [])
          : Promise.resolve([]),
      ]);

      const dedupeById = (rows: any[]) => {
        const seen = new Set<string>();
        return rows.filter((r) => {
          const key = String(r?.id ?? '');
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      };

      return {
        children,
        immunizations: dedupeById([...childImms, ...patientImms]),
        nutritionAssessments: dedupeById([...childNutr, ...patientNutr]),
        growthMeasurements,
        announcements,
      };
    },

    async listPublicData() {
      const [employees, surveillanceCases, announcements, barangays] =
        await Promise.all([
          selectRows(
            'employees',
            'status=eq.Active&select=id,full_name,role,department&order=id.asc&limit=50'
          ).catch(() => []),
          selectRows(
            'surveillance_cases',
            'select=disease,barangay,status,severity,onset_date,created_at&order=created_at.desc&limit=500'
          ).catch(() => []),
          selectRows(
            'announcements',
            'is_active=eq.true&select=id,title,body,category,author,created_at&order=id.desc&limit=20'
          ).catch(() => []),
          selectRows(
            'barangays',
            'select=barangay_no,name,lat,lng,landmark,district,region&limit=250'
          ).catch(() => []),
        ]);
      return {
        employees,
        surveillanceCases,
        announcements,
        barangays,
      };
    },

    async findOrCreatePatient(citizen: VerifiedCitizenIdentity) {
      const existing = await selectRows(
        'patients',
        `citizen_user_id=eq.${encodeURIComponent(String(citizen.citizen_user_id))}&select=id&limit=1`
      );
      if (existing.length > 0 && existing[0]?.id) {
        return Number(existing[0].id);
      }

      const encryptedContact = (await encryptPii(citizen.phone)) || citizen.phone;

      const created = await insertRow('patients', {
        patient_id: `PAT-CTZ-${citizen.citizen_user_id}`,
        citizen_user_id: citizen.citizen_user_id,
        first_name: citizen.first_name,
        last_name: citizen.last_name,
        birth_date: citizen.birth_date,
        gender: citizen.gender,
        contact: encryptedContact,
        email: citizen.email || null,
        address: citizen.address,
        barangay: citizen.barangay,
        registration_date: new Date().toISOString().slice(0, 10),
        status: 'active',
      });
      return Number(created.id);
    },

    async findDefaultActiveEmployeeId() {
      const rows = await selectRows('employees', 'status=eq.Active&select=id&order=id.asc&limit=1');
      return rows.length > 0 && rows[0]?.id ? Number(rows[0].id) : null;
    },

    createAppointment: (row) => insertRow('appointments', row),
    async createPermit(row) {
      const encryptedContact = (await encryptPii(row.contact)) || row.contact;
      const encryptedEmail = row.email ? await encryptPii(row.email) : null;
      return insertRow('permits', {
        ...row,
        contact: encryptedContact,
        email: encryptedEmail,
      });
    },
    createServiceRequest: (row) => insertRow('service_requests', row),
    createWastewaterInvoice: (row) => insertRow('wastewater_invoices', row),
    createFiledReport: (row) => insertRow('surveillance_cases', row),
    createConsentLog: (row) => insertRow('consent_logs', row),
  };
}

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const dbEncryptionKey = Deno.env.get('DB_ENCRYPTION_KEY') || '';
  const signingSecret = Deno.env.get('CITIZEN_HEALTH_SIGNING_SECRET') || '';

  if (!supabaseUrl || !serviceRoleKey || !dbEncryptionKey || !signingSecret) {
    return new Response(JSON.stringify({
      status: 'error',
      code: 'NOT_CONFIGURED',
      message: 'Health integration secrets are not configured.',
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...({
        'Access-Control-Allow-Origin': '*',
      }) },
    });
  }

  const civentralApiBaseUrl =
    Deno.env.get('CIVENTRAL_API_BASE_URL') || 'https://civentral.tech/api/citizen';
  const civentralCitizenApiUrl =
    Deno.env.get('CIVENTRAL_CITIZEN_API_URL') || 'https://api-citizen.civentral.tech/api/citizen';

  const repo = createSupabaseRestRepo(supabaseUrl, serviceRoleKey, dbEncryptionKey);
  return handleCitizenHealthRequest(req, {
    fetchFn: fetch,
    repo,
    civentralApiBaseUrl,
    civentralCitizenApiUrl,
    signingSecret,
  });
});
