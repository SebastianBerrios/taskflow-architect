/** Reads a text field; FormData also allows files, which these forms never send. */
export function field(data: FormData, name: string): string {
  const value = data.get(name);
  return typeof value === 'string' ? value : '';
}
