import React from 'react';

// The address of the game's card back, for a card on the board while its image loads
export const CardBackContext = React.createContext('');

// As a canvas: the sheen over it redraws it every frame, too slow from the SVG for many cards
const backs = new Map<string, Promise<HTMLCanvasElement>>();

export function loadBack(url: string) {
  let back = backs.get(url);
  if (!back) {
    back = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext('2d')?.drawImage(image, 0, 0);
        resolve(canvas);
      };
      image.onerror = () => {
        backs.delete(url);
        reject(new Error(`No card back: ${url}`));
      };
      image.src = url;
    });
    backs.set(url, back);
  }
  return back;
}
