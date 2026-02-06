/**
 * List labels
 */
export const ServiceCategory = {
  RESIDENCY: "RESIDENT_REGISTRATION",
  TAX: "TAX",
  PENSION: "PENSION",
  HEALTH_INSURANCE: "HEALTH_INSURANCE",
  CHILD_CARE: "CHILD_CARE_EDUCATION",
  WELFARE: "SOCIAL_WELFARE",
  SANITATION: "SANITATION_ENVIRONMENT",
  DISASTER: "DISASTER_PREVENTION",
  HOUSING: "HOUSING_FACILITIES",
  OTHER: "OTHER_PROCEDURES",
} as const;

export type ServiceCategory =
  (typeof ServiceCategory)[keyof typeof ServiceCategory];

/**
 * Labels for category
 *
 */
export const SERVICE_CATEGORY_LABELS: Record<ServiceCategory, string> = {
  [ServiceCategory.RESIDENCY]: "Resident Registration & Family Registry",
  [ServiceCategory.TAX]: "Tax",
  [ServiceCategory.PENSION]: "Pension",
  [ServiceCategory.HEALTH_INSURANCE]: "National Health Insurance",
  [ServiceCategory.CHILD_CARE]: "Child Rearing & Education",
  [ServiceCategory.WELFARE]: "Social Welfare (Elderly & Disability)",
  [ServiceCategory.SANITATION]: "Sanitation & Environment (Garbage)",
  [ServiceCategory.DISASTER]: "Disaster Prevention",
  [ServiceCategory.HOUSING]: "Housing & Facilities",
  [ServiceCategory.OTHER]: "Other Procedures",
};
