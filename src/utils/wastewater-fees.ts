export interface WastewaterFeeItem {
  category: string;
  baseFee: number;
  description: string;
}

export interface WastewaterFeeCalculation {
  category: string;
  baseFee: number;
  tax: number;
  total: number;
}

/**
 * Official Caloocan City Revenue Code Wastewater Fee Schedule
 * Synced 1-to-1 with /opt/lampp/htdocs/capstone/config/fee_structure.json
 * (Order of Payment only — payments are collected exclusively by City Treasury)
 */
export const WASTEWATER_FEE_SCHEDULE: WastewaterFeeItem[] = [
  {
    category: 'Septic Tank Desludging (Residential)',
    baseFee: 1500,
    description: 'Standard LGU residential septic tank desludging service',
  },
  {
    category: 'Septic Tank Desludging (Commercial/Industrial)',
    baseFee: 3500,
    description: 'Commercial/industrial establishment septic tank desludging',
  },
  {
    category: 'Septic Tank Compliance Inspection',
    baseFee: 800,
    description: 'PD 856 Ch. XVII septic tank sanitary compliance inspection',
  },
  {
    category: 'Wastewater / Grease Trap Inspection',
    baseFee: 800,
    description: 'Commercial wastewater & grease trap regulatory inspection',
  },
  {
    category: 'Residential',
    baseFee: 1500,
    description: 'Residential septic tank desludging & environmental sanitation fee (Caloocan City Revenue Code)',
  },
  {
    category: 'Commercial',
    baseFee: 3500,
    description: 'Commercial establishment septic tank desludging & wastewater compliance fee',
  },
  {
    category: 'Industrial',
    baseFee: 6000,
    description: 'Industrial facility high-capacity desludging & wastewater regulatory fee',
  },
  {
    category: 'Institutional (Public/LGU)',
    baseFee: 0,
    description: 'Public schools, barangay halls, health centers & LGU facilities (Exempt per Local Revenue Code)',
  },
  {
    category: 'LGU Public Facility Desludging',
    baseFee: 0,
    description: 'Exempt LGU public facility desludging service',
  },
];

/**
 * Clean citizen-facing wastewater service options shown in the Citizen App dropdown
 * (excludes internal/LGU-only categories).
 */
export const CITIZEN_WASTEWATER_SERVICES: WastewaterFeeItem[] = WASTEWATER_FEE_SCHEDULE.filter(
  (item) =>
    item.category === 'Septic Tank Desludging (Residential)' ||
    item.category === 'Septic Tank Desludging (Commercial/Industrial)' ||
    item.category === 'Septic Tank Compliance Inspection'
);

const TAX_RATE = 0.06;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateWastewaterFee(serviceType: string): WastewaterFeeCalculation {
  const st = String(serviceType || '').trim().toLowerCase();

  for (const item of WASTEWATER_FEE_SCHEDULE) {
    if (item.category.toLowerCase() === st) {
      const tax = round2(item.baseFee * TAX_RATE);
      return {
        category: item.category,
        baseFee: item.baseFee,
        tax,
        total: round2(item.baseFee + tax),
      };
    }
  }

  if (st.includes('industrial') && !st.includes('commercial')) {
    return { category: 'Industrial', baseFee: 6000, tax: 360, total: 6360 };
  }
  if (st.includes('commercial')) {
    return {
      category: 'Septic Tank Desludging (Commercial/Industrial)',
      baseFee: 3500,
      tax: 210,
      total: 3710,
    };
  }
  if (st.includes('institutional') || st.includes('public') || st.includes('lgu')) {
    return { category: 'LGU Public Facility Desludging', baseFee: 0, tax: 0, total: 0 };
  }
  if (st.includes('grease')) {
    return {
      category: 'Wastewater / Grease Trap Inspection',
      baseFee: 800,
      tax: 48,
      total: 848,
    };
  }
  if (st.includes('inspection')) {
    return {
      category: 'Septic Tank Compliance Inspection',
      baseFee: 800,
      tax: 48,
      total: 848,
    };
  }

  return {
    category: 'Septic Tank Desludging (Residential)',
    baseFee: 1500,
    tax: 90,
    total: 1590,
  };
}

export function formatPhpAmount(amount: number): string {
  return `₱${amount.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
