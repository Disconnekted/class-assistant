// The small pictures on the buttons. Drawn for this app, as lines on a 24 by 24 sheet.

const LINES = {
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  more: 'M4.5 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M10.8 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M17.1 12a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0',
  marker: 'M5 4h14v16l-7-4-7 4z',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  open: 'M3 7V5.5A1.5 1.5 0 0 1 4.5 4H9l2 3h8.5A1.5 1.5 0 0 1 21 8.5V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  undo: 'M8 5L4 9l4 4M4 9h10a6 5.5 0 0 1 0 11H9',
  redo: 'M16 5l4 4-4 4M20 9H10a6 5.5 0 0 0 0 11h5',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  screen: 'M3 5h18v11H3zM8 20h8M12 16v4',
  pages: 'M3 5h8v14H3zM13 5h8v14h-8z',
  save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4 19.5h16',
  move: 'M8 12V6.2a1.6 1.6 0 0 1 3.2 0V11V4.8a1.6 1.6 0 0 1 3.2 0V11V6.4a1.6 1.6 0 0 1 3.2 0V14c0 4-2.2 6.5-5.6 6.5-3 0-4.400-1.500-5.700-3.900L4 13.400c-.6-1.700 1.500-2.500 2.500-1.200L8 14',
  highlight: 'M9.500 14.500l-2-2L15.500 4l4.500 4.500-8.500 8zM7.500 12.500L5 16l3 3 3.500-2.500M4 21.500h16',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20.500h14',
  pen: 'M4 20l1-4.500L16.500 4a2 2 0 0 1 3 3L8 18.800zM14.500 6l3.500 3.500',
  note: 'M4 4h16v11l-5 5H4zM20 15h-5v5M8 9h8M8 13h4',
  eraser: 'M8.500 19.500L3.500 14.500l10-10 7 7-8 8zM9 9l7 7M8.500 19.500H21',
  find: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300L20.500 20.500',
  marks: 'M4 6h.01M4 12h.01M4 18h.01M8.500 6H20M8.500 12H20M8.500 18H20',
  prepare: 'M6 4h12v17H6zM9 4V2.500h6V4M9 11l2 2 4-4M9 17h6',
  board: 'M9 9.500h6v5H9zM9 10L5.500 7M15 10l3.500-3M9 14l-3.500 3M15 14l3.500 3M3 4.500h4v3H3zM17 4.500h4v3h-4zM3 16.500h4v3H3zM17 16.500h4v3h-4z',
  tasks: 'M4 4h16v16H4zM8 12l3 3 5.500-6',
  tests: 'M4 6l1.500 1.500L8 5M4 12l1.500 1.500L8 11M4 18l1.500 1.500L8 17M11.500 6H20M11.500 12H20M11.500 18H20',
  activities: 'M8 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 8 11zM2.500 19.500c0-3 2.300-5.500 5.500-5.500s5.500 2.500 5.500 5.500M16.500 12a2.600 2.600 0 1 0 0-5.200M16.500 14.500c2.900 0 5 2.100 5 5',
  help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.300 9.300a2.700 2.700 0 1 1 3.900 2.400c-.8.400-1.200.900-1.200 1.900M12 16.800h.01',
};
const SVG = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', LINES[name]);
  svg.append(path);
  return svg;
}

/** Puts the picture in front of the words of every element that asks for one with data-icon. */
export function drawIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]')) element.prepend(icon(element.dataset.icon));
}
