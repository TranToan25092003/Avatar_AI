from enum import Enum


class ServiceCategory(str, Enum):
    BIRTH_REGISTRATION = "birth_registration"
    CITIZEN_ID = "citizen_id"
    MARRIAGE = "marriage"
    RESIDENCE = "residence"
    CONSTRUCTION_PERMIT = "construction_permit"
    BUSINESS_REGISTRATION = "business_registration"
    PASSPORT = "passport"
    VEHICLE_REGISTRATION = "vehicle_registration"
    DRIVING_LICENSE = "driving_license"
    LAND_CERTIFICATE = "land_certificate"
    HEALTH_INSURANCE = "health_insurance"
    DEATH_REGISTRATION = "death_registration"
    MARITAL_STATUS = "marital_status"
    CRIMINAL_RECORD = "criminal_record"
    NOTARIZATION = "notarization"
    GENERAL = "general"
    OTHER = "other"


def get_categories_string() -> str:
    return ", ".join([f'"{c.value}"' for c in ServiceCategory])


# English topic names for prompt injection
# LLM will translate to target language in user_response automatically
AVAILABLE_TOPICS = [
    "Birth Registration",
    "Citizen ID Card (CCCD)",
    "Marriage Registration",
    "Temporary Residence Registration",
    "Construction Permit",
    "Business Registration",
    "Passport Issuance",
    "Vehicle/Motorbike Registration",
    "Driving License",
    "Land Certificate (Red Book)",
    "Health Insurance Card",
    "Death Registration",
    "Marital Status Confirmation",
    "Criminal Record Certificate",
    "Contract Notarization",
]


def get_available_topics_display() -> str:
    """Get available topics as comma-separated string for prompt injection."""
    return ", ".join(AVAILABLE_TOPICS)
