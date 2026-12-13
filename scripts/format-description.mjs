// Turns typed "•" bullets in a GHL product description into real HTML lists.
// GHL sends either plain text (newlines) or rich-text HTML (<p>, <br>), and pasted bullets
// often arrive several to a line, so all three are treated as line breaks.
// Descriptions without a typed bullet (including real GHL lists) are returned untouched.

const BLOCK_TAG = /^<\/?(ul|ol|li|h[1-6]|div|table|blockquote|hr)\b/i;

export function formatDescription(text) {
  if (!text) return text;
  const source = text.replace(/&bull;|&#8226;/g, '•');
  if (!source.includes('•')) return text;

  const lines = source
    .replace(/&nbsp;/g, ' ')
    .replace(/<\/?p\b[^>]*>|<br\s*\/?>/gi, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  const html = [];
  let items = [];
  const closeList = () => {
    if (items.length) html.push(`<ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`);
    items = [];
  };
  const addBlock = line => {
    closeList();
    html.push(BLOCK_TAG.test(line) ? line : `<p>${line}</p>`);
  };

  for (const line of lines) {
    // Anything before the first "•" is ordinary text; everything after each "•" is one item.
    const [lead, ...bullets] = line.split('•').map(part => part.trim());
    if (lead) addBlock(lead);
    items.push(...bullets.filter(Boolean));
  }
  closeList();

  return html.join('');
}
