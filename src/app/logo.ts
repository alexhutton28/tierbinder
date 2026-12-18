// The logo, public/tierbinder-logo.svg: Bindey's binder, then the name. Its viewBox is
// 129×28, the binder the first 23.76 of its width; change these with the file.
export const LOGO_SRC = '/tierbinder-logo.svg';
const VIEW_WIDTH = 129;
const VIEW_HEIGHT = 28;
const VIEW_MARK_WIDTH = 23.76;

// Drawn 25px tall everywhere: the top bar, the folded sidebar's bar, and the binder alone
// where the top bar's was while the sidebar is hidden
export const LOGO_HEIGHT = 25;
export const LOGO_WIDTH = (VIEW_WIDTH * LOGO_HEIGHT) / VIEW_HEIGHT;
export const LOGO_MARK_WIDTH = (VIEW_MARK_WIDTH * LOGO_HEIGHT) / VIEW_HEIGHT;
