// Browser storage throws when it's blocked (private windows, site settings) or full

type StorageName = 'localStorage' | 'sessionStorage';

export function readStored(storage: StorageName, key: string) {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
}

// Whether it was saved
export function writeStored(storage: StorageName, key: string, value: string) {
  try {
    window[storage].setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
