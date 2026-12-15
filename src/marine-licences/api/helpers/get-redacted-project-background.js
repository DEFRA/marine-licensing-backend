export const getRedactedProjectBackground = ({
  projectBackground,
  redactions
}) => redactions?.projectBackground?.redactedText ?? projectBackground
