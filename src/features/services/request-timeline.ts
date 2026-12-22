export type TimelineStepState = 'done' | 'current' | 'upcoming' | 'error';

export interface RequestTimelineStep {
  label: string;
  detail: string;
  state: TimelineStepState;
}

export interface RequestTimelineResult {
  steps: RequestTimelineStep[];
  nextStep: string;
  rejectionReason: string | null;
}

export interface RequestTimelineInput {
  id: string;
  category: string;
  status: string;
  paid?: boolean;
  rejectionReason?: string | null;
  inspectionDate?: string | null;
  certificateHint?: string;
  certificateDate?: string;
}

function isPaidRecord(input: RequestTimelineInput): boolean {
  if (typeof input.paid === 'boolean') return input.paid;
  return /paid via city treasury/i.test(input.certificateHint || '');
}

export function buildRequestTimeline(input: RequestTimelineInput): RequestTimelineResult {
  const category = String(input.category || '').toUpperCase();
  const status = String(input.status || '').toLowerCase();
  const isRejected = status.includes('rejected') || status.includes('cancelled') || status.includes('denied');
  const isExpired = status.includes('expired');
  const isApproved =
    status.includes('approved') ||
    status.includes('completed') ||
    status.includes('verified') ||
    status.includes('resolved') ||
    status.includes('confirmed');
  const isInReview =
    status.includes('review') ||
    status.includes('progress') ||
    status.includes('scheduled') ||
    status.includes('assigned') ||
    status.includes('investigat');

  const rawReason = String(input.rejectionReason || '').trim();
  const rejectionReason = isRejected
    ? rawReason || 'No specific rejection reason was recorded. Please contact the City Health Office.'
    : null;

  if (category === 'SANITATION PERMIT') {
    const paid = isPaidRecord(input);
    const inspDetail = input.inspectionDate
      ? `Scheduled: ${input.inspectionDate}`
      : 'Sanitation Inspector review';

    if (isRejected || isExpired) {
      return {
        steps: [
          { label: 'Application Submitted', detail: input.certificateDate || 'Received', state: 'done' },
          { label: 'Treasury O.R. Payment', detail: paid ? 'Verified' : 'Unpaid', state: paid ? 'done' : 'upcoming' },
          { label: 'Inspection & Review', detail: inspDetail, state: 'done' },
          { label: isExpired ? 'Permit Expired' : 'Application Rejected', detail: isExpired ? 'Renewal required' : 'Action needed', state: 'error' },
        ],
        nextStep: isExpired
          ? 'Your permit has expired. Submit a renewal application to restore active status.'
          : 'Your application was rejected. Review the reason below and submit a new application once corrected.',
        rejectionReason,
      };
    }

    if (isApproved) {
      return {
        steps: [
          { label: 'Application Submitted', detail: 'Received', state: 'done' },
          { label: 'Treasury O.R. Payment', detail: 'Verified', state: 'done' },
          { label: 'Inspection & Review', detail: 'Passed', state: 'done' },
          { label: 'Permit Approved', detail: 'Ready to present', state: 'done' },
        ],
        nextStep: 'Your sanitation permit is approved. Present the QR code above during inspection checks.',
        rejectionReason: null,
      };
    }

    if (!paid) {
      return {
        steps: [
          { label: 'Application Submitted', detail: 'Received', state: 'done' },
          { label: 'Treasury O.R. Payment', detail: 'Awaiting O.R.', state: 'current' },
          { label: 'Inspection & Review', detail: inspDetail, state: 'upcoming' },
          { label: 'Permit Approval', detail: 'Pending', state: 'upcoming' },
        ],
        nextStep: "Pay your Order of Payment at the City Treasurer's Office and present the Official Receipt to the Sanitation Division.",
        rejectionReason: null,
      };
    }

    return {
      steps: [
        { label: 'Application Submitted', detail: 'Received', state: 'done' },
        { label: 'Treasury O.R. Payment', detail: 'Verified', state: 'done' },
        { label: 'Inspection & Review', detail: inspDetail, state: 'current' },
        { label: 'Permit Approval', detail: 'Pending', state: 'upcoming' },
      ],
      nextStep: isInReview
        ? 'Your payment is verified and your application is under inspection/review by the Sanitation Division.'
        : 'Your payment is verified. Awaiting Sanitation Inspector assignment and review.',
      rejectionReason: null,
    };
  }

  if (category === 'WASTEWATER SERVICE') {
    if (isRejected) {
      return {
        steps: [
          { label: 'Request Filed', detail: 'Received', state: 'done' },
          { label: 'Scheduling & Billing', detail: 'Closed', state: 'done' },
          { label: 'Request Rejected', detail: 'Action needed', state: 'error' },
        ],
        nextStep: 'Your wastewater request was declined. Review the reason below or contact Wastewater Services.',
        rejectionReason,
      };
    }
    if (isApproved) {
      return {
        steps: [
          { label: 'Request Filed', detail: 'Received', state: 'done' },
          { label: 'Scheduling & Billing', detail: 'Confirmed', state: 'done' },
          { label: 'Service Completed', detail: 'Done', state: 'done' },
        ],
        nextStep: 'Your wastewater service request has been completed.',
        rejectionReason: null,
      };
    }
    return {
      steps: [
        { label: 'Request Filed', detail: 'Received', state: 'done' },
        { label: 'Scheduling & Billing', detail: isInReview ? 'Scheduled' : 'Pending review', state: isInReview ? 'done' : 'current' },
        { label: 'Field Dispatch', detail: isInReview ? 'In progress' : 'Upcoming', state: isInReview ? 'current' : 'upcoming' },
      ],
      nextStep: isInReview
        ? 'Your wastewater request is scheduled. Prepare site access for the accredited desludging team.'
        : 'Your request is queued for review and scheduling by Wastewater Services.',
      rejectionReason: null,
    };
  }

  if (category === 'APPOINTMENT') {
    if (isRejected) {
      return {
        steps: [
          { label: 'Appointment Booked', detail: 'Received', state: 'done' },
          { label: 'Cancelled / Declined', detail: 'Closed', state: 'error' },
        ],
        nextStep: 'This appointment was cancelled. Book a new slot if you still need a consultation.',
        rejectionReason,
      };
    }
    if (isApproved) {
      return {
        steps: [
          { label: 'Appointment Booked', detail: 'Received', state: 'done' },
          { label: 'Confirmed', detail: input.certificateDate || 'Scheduled', state: 'done' },
          { label: 'Health Center Visit', detail: status.includes('completed') ? 'Completed' : 'Ready', state: status.includes('completed') ? 'done' : 'current' },
        ],
        nextStep: status.includes('completed')
          ? 'Your health center consultation is completed.'
          : 'Present your QR code at the health center reception on your scheduled date.',
        rejectionReason: null,
      };
    }
    return {
      steps: [
        { label: 'Appointment Booked', detail: 'Received', state: 'done' },
        { label: 'Confirmation', detail: 'Awaiting clinic', state: 'current' },
        { label: 'Health Center Visit', detail: input.certificateDate || 'Upcoming', state: 'upcoming' },
      ],
      nextStep: 'Your appointment is pending confirmation from the assigned health center.',
      rejectionReason: null,
    };
  }

  // FILED REPORT / IMMUNIZATION RECORD / fallback
  if (isApproved) {
    return {
      steps: [
        { label: 'Submitted', detail: 'Logged', state: 'done' },
        { label: 'Reviewed', detail: 'Verified', state: 'done' },
        { label: 'Completed', detail: 'Closed', state: 'done' },
      ],
      nextStep: 'This record has been verified and completed by the City Health Office.',
      rejectionReason: null,
    };
  }

  return {
    steps: [
      { label: 'Submitted', detail: 'Logged', state: 'done' },
      { label: 'Under Review', detail: 'In progress', state: 'current' },
      { label: 'Resolution', detail: 'Pending', state: 'upcoming' },
    ],
    nextStep: 'Your submission is being reviewed by the City Health & Sanitation team.',
    rejectionReason,
  };
}
