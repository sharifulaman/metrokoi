import Accessibility from 'lucide-react-native/icons/accessibility';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowUpDown from 'lucide-react-native/icons/arrow-up-down';
import ArrowUpFromLine from 'lucide-react-native/icons/arrow-up-from-line';
import ArrowUpRight from 'lucide-react-native/icons/arrow-up-right';
import Bell from 'lucide-react-native/icons/bell';
import Box from 'lucide-react-native/icons/box';
import Building from 'lucide-react-native/icons/building';
import Calendar from 'lucide-react-native/icons/calendar';
import Check from 'lucide-react-native/icons/check';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import CircleDot from 'lucide-react-native/icons/circle-dot';
import CirclePlus from 'lucide-react-native/icons/circle-plus';
import CircleStop from 'lucide-react-native/icons/circle-stop';
import Clock from 'lucide-react-native/icons/clock';
import Compass from 'lucide-react-native/icons/compass';
import CreditCard from 'lucide-react-native/icons/credit-card';
import DoorOpen from 'lucide-react-native/icons/door-open';
import Footprints from 'lucide-react-native/icons/footprints';
import Globe from 'lucide-react-native/icons/globe';
import Info from 'lucide-react-native/icons/info';
import Layers from 'lucide-react-native/icons/layers';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import List from 'lucide-react-native/icons/list';
import Locate from 'lucide-react-native/icons/locate';
import LocateFixed from 'lucide-react-native/icons/locate-fixed';
import Lock from 'lucide-react-native/icons/lock';
import MapIcon from 'lucide-react-native/icons/map';
import MapPin from 'lucide-react-native/icons/map-pin';
import MapPinOff from 'lucide-react-native/icons/map-pin-off';
import Navigation from 'lucide-react-native/icons/navigation';
import Moon from 'lucide-react-native/icons/moon';
import Nfc from 'lucide-react-native/icons/nfc';
import PenLine from 'lucide-react-native/icons/pen-line';
import PersonStanding from 'lucide-react-native/icons/person-standing';
import Plus from 'lucide-react-native/icons/plus';
import Radio from 'lucide-react-native/icons/radio';
import Receipt from 'lucide-react-native/icons/receipt';
import ReceiptText from 'lucide-react-native/icons/receipt-text';
import Route from 'lucide-react-native/icons/route';
import ScanLine from 'lucide-react-native/icons/scan-line';
import Search from 'lucide-react-native/icons/search';
import Settings from 'lucide-react-native/icons/settings';
import Share2 from 'lucide-react-native/icons/share-2';
import Shield from 'lucide-react-native/icons/shield';
import Smartphone from 'lucide-react-native/icons/smartphone';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import Star from 'lucide-react-native/icons/star';
import Sun from 'lucide-react-native/icons/sun';
import Ticket from 'lucide-react-native/icons/ticket';
import TrainFront from 'lucide-react-native/icons/train-front';
import Trash2 from 'lucide-react-native/icons/trash-2';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import Users from 'lucide-react-native/icons/users';
import Wallet from 'lucide-react-native/icons/wallet';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import X from 'lucide-react-native/icons/x';
import Play from 'lucide-react-native/icons/play';
import ZoomIn from 'lucide-react-native/icons/zoom-in';
import ZoomOut from 'lucide-react-native/icons/zoom-out';
import type { LucideIcon } from 'lucide-react-native';

import Svg, { Path, Rect } from 'react-native-svg';

import { useTheme } from '@/theme/useTheme';

import type { IconName, IconProps } from './types';

type GlyphProps = { size?: number | string; color?: string; strokeWidth?: number | string };

/** The design's own metro-train glyph (rounded body with two legs). */
const MetroGlyph = ({ size = 20, color = '#000', strokeWidth = 2 }: GlyphProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Rect x="5" y="3" width="14" height="14" rx="3" />
    <Path d="M5 11h14M9 21l2-4M15 21l-2-4" />
  </Svg>
);

/** The design's contactless mark (four arcs). */
const ContactlessGlyph = ({ size = 20, color = '#000', strokeWidth = 2 }: GlyphProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M6 8.32a7.43 7.43 0 0 1 0 7.36" />
    <Path d="M9.46 6.21a11.76 11.76 0 0 1 0 11.58" />
    <Path d="M12.91 4.1a15.91 15.91 0 0 1 .01 15.8" />
    <Path d="M16.37 2a20.16 20.16 0 0 1 0 20" />
  </Svg>
);

const MAP: Record<IconName, LucideIcon> = {
  train: MetroGlyph as unknown as LucideIcon,
  map: MapIcon,
  list: List,
  route: Route,
  card: CreditCard,
  more: LayoutGrid,
  search: Search,
  star: Star,
  back: ChevronLeft,
  chevron: ChevronRight,
  swap: ArrowUpDown,
  locate: LocateFixed,
  /** locate button while the map is NOT centred on the rider (crosshair without the centre dot) */
  locateIdle: Locate,
  /** locate button in compass mode: the map turns with the phone */
  navigate: Navigation,
  compass: Compass,
  box: Box,
  gate: DoorOpen,
  walk: Footprints,
  info: Info,
  shield: ShieldCheck,
  bell: Bell,
  globe: Globe,
  moon: Moon,
  sun: Sun,
  history: ReceiptText,
  wallet: Wallet,
  nfc: ContactlessGlyph as unknown as LucideIcon,
  live: Radio,
  clock: Clock,
  users: Users,
  arrowRight: ArrowRight,
  layers: Layers,
  close: X,
  stop: CircleStop,
  share: Share2,
  trash: Trash2,
  offline: WifiOff,
  gpsOff: MapPinOff,
  calendar: Calendar,
  building: Building,
  lift: ArrowUpFromLine,
  scan: ScanLine,
  settings: Settings,
  ticket: Ticket,
  receipt: Receipt,
  dot: CircleDot,
  accessibility: Accessibility,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
  play: Play,
  add: Plus,
  edit: PenLine,
  check: Check,
  pin: MapPin,
  lock: Lock,
  person: PersonStanding,
  grid: LayoutGrid,
  warning: TriangleAlert,
  circlePlus: CirclePlus,
  phone: Smartphone,
  arrowUpRight: ArrowUpRight,
  metro: MetroGlyph as unknown as LucideIcon,
  contactless: ContactlessGlyph as unknown as LucideIcon,
  shieldPlain: Shield,
};

export function Icon({ name, size = 20, tone = 'ink', color, strokeWidth = 2, testID }: IconProps) {
  const { c } = useTheme();
  const toneColor: Record<NonNullable<IconProps['tone']>, string> = {
    ink: c.ink,
    muted: c.inkMuted,
    brand: c.brand,
    danger: c.danger,
    inverse: c.inverse,
    onBrand: c.onBrand,
    live: c.live,
    estimated: c.estimated,
    outline: c.outline,
  };
  const Cmp = MAP[name];
  return <Cmp size={size} color={color ?? toneColor[tone]} strokeWidth={strokeWidth} testID={testID} />;
}

export type { IconName, IconProps } from './types';
