export function getDefaultStatusDefinitionId(definitions = []) {
  const definition = definitions.find((item) => item.kind === 'status' && item.isDefault);
  return definition ? String(definition.id) : '';
}
