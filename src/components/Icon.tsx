import {
  AlignLeft, Ban, Bell, BookOpen, Bot, ChartColumn, Check, ChevronDown, CircleCheck, CircleQuestionMark, CircleX,
  ClipboardList, CodeXml, Compass, Database, Dices, Download, Dumbbell, Eye, EyeOff, FilePenLine, FileText, Flame,
  FlaskConical, FolderOpen, Gem, Hourglass, Info, KeyRound, Layers, Library, Lightbulb, Link2, LogOut, Medal,
  Megaphone, MessageSquare, PartyPopper, Pencil, PenLine, Play, Plus, Receipt, RefreshCw, Save, ScrollText, Search,
  Square, Star, Swords, Table2, Target, ThumbsUp, Ticket, Timer, Trash2, TreePine, TrendingUp, TriangleAlert, Trophy,
  Undo2, Upload, Users, Wrench, X, Zap,
} from 'lucide-react';

/** Every icon the app uses, by meaning. One line style everywhere instead of emojis. */
const ICONS = {
  align: AlignLeft, ban: Ban, bell: Bell, book: BookOpen, bot: Bot, chart: ChartColumn, check: Check,
  chevron: ChevronDown, correct: CircleCheck, unsure: CircleQuestionMark, wrong: CircleX, clipboard: ClipboardList,
  code: CodeXml, compass: Compass, database: Database, dice: Dices, download: Download, strong: Dumbbell, eye: Eye,
  'eye-off': EyeOff, test: FilePenLine, file: FileText, flame: Flame, lab: FlaskConical, folder: FolderOpen, gem: Gem,
  waiting: Hourglass, info: Info, key: KeyRound, layers: Layers, library: Library, hint: Lightbulb, link: Link2,
  'sign-out': LogOut, medal: Medal, announce: Megaphone, comment: MessageSquare, party: PartyPopper, edit: Pencil,
  write: PenLine, play: Play, plus: Plus, receipt: Receipt, refresh: RefreshCw, save: Save, scroll: ScrollText,
  search: Search, stop: Square, star: Star, quest: Swords, table: Table2, target: Target, 'thumbs-up': ThumbsUp,
  ticket: Ticket, timer: Timer, trash: Trash2, tree: TreePine, trend: TrendingUp, warning: TriangleAlert,
  trophy: Trophy, undo: Undo2, upload: Upload, users: Users, tools: Wrench, x: X, zap: Zap,
} as const;

export type IconName = keyof typeof ICONS;

/** Sized by the text around it. Give a label only when the icon stands alone and means something. */
export function Icon({ name, label }: { name: IconName; label?: string }) {
  const Svg = ICONS[name];
  return (
    <Svg
      className={`ic ic-${name}`}
      size="1.15em"
      strokeWidth={2.2}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    />
  );
}
