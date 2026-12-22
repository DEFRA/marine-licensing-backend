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

    if (isTextRedaction(redaction)) {
      result[key] = redaction.redactedText
    } else if (isObject(redaction) && !('withhold' in redaction)) {
      result[key] = overlayRedactions(value[key], redaction)
    }
  }

  return result
}

// Redactions mirror the licence's own shape (see buildFieldPath), so each
// redactedText replaces the value at the same path. Withheld locations and
// documents are not text and are left for the caller to handle.
export const applyTextRedactions = ({ redactions, ...marineLicence }) =>
  overlayRedactions(marineLicence, redactions ?? {})
