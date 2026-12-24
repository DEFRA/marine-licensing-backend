const isObject = (value) => typeof value === 'object' && value !== null

const isTextRedaction = (redaction) =>
  isObject(redaction) && 'redactedText' in redaction

const overlayRedactions = (value, redactions) => {
  if (!isObject(value)) {
    return value
  }

  const result = Array.isArray(value) ? [...value] : { ...value }

  for (const [key, redaction] of Object.entries(redactions)) {
    if (!(key in value)) {
      continue
    }

    result[key] = redactValue(value[key], redaction)

    // Coded fields are stored beside a display copy (activitySubType and
    // activitySubTypeLabel) that would otherwise reveal the redacted value.
    const labelKey = `${key}Label`
    if (isTextRedaction(redaction) && labelKey in value) {
      result[labelKey] = redaction.redactedText
    }
  }

  return result
}

const redactValue = (value, redaction) => {
  if (isTextRedaction(redaction)) {
    return redaction.redactedText
  }

  if (isObject(redaction) && !('withhold' in redaction)) {
    return overlayRedactions(value, redaction)
  }

  return value
}

// Redactions mirror the licence's own shape (see buildFieldPath), so each
// redactedText replaces the value at the same path. Withheld locations and
// documents are not text and are left for the caller to handle.
export const applyTextRedactions = ({ redactions, ...marineLicence }) =>
  overlayRedactions(marineLicence, redactions ?? {})
