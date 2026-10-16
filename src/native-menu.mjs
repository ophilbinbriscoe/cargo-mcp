// Cargo's context menus can render before their pointer interaction is armed.
// Native calibration captured ignored immediate clicks; a hovered 500ms dwell
// reliably activated the same visible option. This is one bounded UI settling
// delay, not a write retry. The caller still journals and independently verifies.
export async function clickNativeMenuOption(locator){await locator.waitFor({state:'visible'});await locator.hover();await locator.page().waitForTimeout(500);await locator.click();}
