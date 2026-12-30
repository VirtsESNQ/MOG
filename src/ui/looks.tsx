/** Optional colour worlds. Each one only replaces surface and text tokens, so profit and loss keep the colours you chose. */
export type LookDef = { id: string; l: string; base: 'dark' | 'light'; accent: string; v: Record<string, string> };
const V = (bg: string, bg2: string, panel: string, raise: string, hover: string, line: string, line2: string, text: string, text2: string, muted: string): Record<string, string> => ({ '--bg': bg, '--bg2': bg2, '--panel': panel, '--raise': raise, '--hover': hover, '--line': line, '--line2': line2, '--text': text, '--text2': text2, '--muted': muted });
export const LOOKS: LookDef[] = [
  { id: 'mog', l: 'MOG', base: 'dark', accent: '#779BFF', v: {} },
  { id: 'midnight', l: 'Midnight', base: 'dark', accent: '#8FB4FF', v: V('#070B1A', '#0B1124', '#0F1730', '#142040', '#1B294F', '#1E2C52', '#2D3F6E', '#EAF0FF', '#A3B2D8', '#8595C0') },
  { id: 'forest', l: 'Forest', base: 'dark', accent: '#E3C26B', v: V('#08110D', '#0C1813', '#11201A', '#172A22', '#1E372D', '#1F372D', '#305143', '#ECF5EF', '#A2BBAE', '#859F92') },
  { id: 'plum', l: 'Plum', base: 'dark', accent: '#FF9FB2', v: V('#130B17', '#1A1020', '#22162A', '#2B1C35', '#382545', '#382546', '#523866', '#F7EEFA', '#C1AACB', '#A48DB0') },
  { id: 'ember', l: 'Ember', base: 'dark', accent: '#FF9A5A', v: V('#120C0A', '#1A110E', '#221713', '#2C1E18', '#392820', '#382820', '#573E32', '#FBF1EC', '#C9B1A5', '#AB9285') },
  { id: 'terminal', l: 'Terminal', base: 'dark', accent: '#7BE0A6', v: V('#000000', '#050706', '#0A0D0B', '#101512', '#18201B', '#1B241F', '#2F3D35', '#DDF5E6', '#94B3A0', '#789685') },
  { id: 'harbour', l: 'Harbour', base: 'dark', accent: '#F2B65A', v: V('#07131A', '#0B1A23', '#10222D', '#162C39', '#1E3847', '#1E3745', '#31505F', '#EDF5F7', '#A0B8C2', '#809BA7') },
  { id: 'brass', l: 'Brass', base: 'dark', accent: '#D9B871', v: V('#0F0F0C', '#161611', '#1D1D17', '#26261E', '#313127', '#313127', '#4C4B3C', '#F6F3E8', '#BAB59F', '#9A957F') },
  { id: 'observatory', l: 'Observatory', base: 'dark', accent: '#B9A7FF', v: V('#0C0A1C', '#121027', '#191632', '#221E42', '#2D2856', '#2C2753', '#443D78', '#F0EEFB', '#B0A9D6', '#918ABB') },
  { id: 'verdigris', l: 'Verdigris', base: 'dark', accent: '#5FC9B4', v: V('#0D1112', '#13191A', '#1A2223', '#222D2E', '#2C3A3B', '#2B393A', '#435758', '#EEF5F4', '#A8B9B7', '#879A98') },
  { id: 'graphite', l: 'Graphite', base: 'dark', accent: '#D9DEE6', v: V('#0A0B0D', '#101114', '#16181C', '#1D2025', '#272A31', '#272A30', '#3E434C', '#F4F5F7', '#B0B5BE', '#8F959F') },
  { id: 'overnight', l: 'Overnight', base: 'dark', accent: '#6CC6EE', v: V('#040B12', '#08131C', '#0D1B27', '#122533', '#193142', '#193040', '#2B4A60', '#E9F6FC', '#9DB9C8', '#7F9CAC') },
  { id: 'opening', l: 'Opening bell', base: 'dark', accent: '#FFA878', v: V('#0B0A18', '#121022', '#19172D', '#221F3B', '#2D294D', '#2C294A', '#464069', '#F8F1F0', '#B9B0C8', '#978EAB') },
  { id: 'field', l: 'Order book', base: 'dark', accent: '#C6D36B', v: V('#0A0C06', '#11140B', '#181C10', '#202516', '#2B311E', '#2A301D', '#454E30', '#F5F7E8', '#B5BB9C', '#949B7B') },
  { id: 'sand', l: 'Sand', base: 'light', accent: '#2F4DA8', v: V('#EAE2D5', '#F3EDE3', '#FFFDF9', '#FFFFFF', '#F0E8DB', '#DFD4C2', '#C3B59E', '#231C13', '#5B4F3F', '#6B5E4C') },
  { id: 'ledger', l: 'Ledger', base: 'light', accent: '#8A2F3B', v: V('#E3E6DA', '#EEF0E7', '#FBFCF7', '#FFFFFF', '#E8EBDF', '#D3D8C6', '#B4BBA2', '#1B2118', '#4C5545', '#5C6654') },
  { id: 'drafting', l: 'Drafting', base: 'light', accent: '#3A46B5', v: V('#DFE1EC', '#ECEDF5', '#FFFFFF', '#FFFFFF', '#E5E7F1', '#D1D4E3', '#AFB4CC', '#151829', '#474D69', '#565C79') },
  { id: 'sky', l: 'Morning', base: 'light', accent: '#1F6FD6', v: V('#DFEAF5', '#ECF3FA', '#FFFFFF', '#FFFFFF', '#E3EDF7', '#D0DEEC', '#B0C5DA', '#10202F', '#435A70', '#50667D') },
  { id: 'mint', l: 'Mint', base: 'light', accent: '#0B7F6B', v: V('#DDEDE7', '#EBF5F1', '#FFFFFF', '#FFFFFF', '#E1F0EA', '#CCE1D9', '#A9C9BD', '#0F231D', '#3F5D53', '#4C685E') },
  { id: 'rose', l: 'Blush', base: 'light', accent: '#B8325F', v: V('#F4E2E6', '#FAEFF1', '#FFFFFF', '#FFFFFF', '#F7E6EA', '#EAD0D6', '#D6AEB8', '#2A1319', '#6B4751', '#805C66') }];
export const lookDef = (id: string): LookDef => LOOKS.find(x => x.id === id) ?? LOOKS[0]!;
