/** 指定した名前が未登録なら、その名前でチェックシートを作成できる。 */
export async function canCreateCheckSheetWithName(
  name: string,
  nameLookup: { existsSheetName(name: string): Promise<boolean> },
): Promise<boolean> {
  const nameTaken: boolean = await nameLookup.existsSheetName(name)
  return !nameTaken
}
