let context: CanvasRenderingContext2D | null = null;

export function textWidth(text: string, fontFamily: string, size: number, weight = '400') {
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) return 0;
  context.font = `${weight} ${size}px ${fontFamily}`;
  return context.measureText(text).width;
}
