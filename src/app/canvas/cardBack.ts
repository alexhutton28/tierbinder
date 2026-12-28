import React from 'react';

// The address of the game's card back, for a card on the board while its image loads
export const CardBackContext = React.createContext('');

const backs = new Map<string, Promise<HTMLImageElement>>();

export function loadBack(url: string) {
  let back = backs.get(url);
  if (!back) {
    back = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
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
