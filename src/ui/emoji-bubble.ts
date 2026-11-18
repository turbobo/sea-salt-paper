export function shouldFlipEmojiBubble(
  anchorLeft: number,
  bubbleWidth: number,
  viewportWidth: number,
  margin = 8,
): boolean {
  return anchorLeft + bubbleWidth > viewportWidth - margin;
}
