"use client";
// Core's glyphs as Material Icons.

import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import BarChartIcon from "@mui/icons-material/BarChart";
import BlockIcon from "@mui/icons-material/Block";
import BoltIcon from "@mui/icons-material/Bolt";
import CalendarTodayIcon from "@mui/icons-material/CalendarToday";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import CloudOutlinedIcon from "@mui/icons-material/CloudOutlined";
import CodeIcon from "@mui/icons-material/Code";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CropSquareIcon from "@mui/icons-material/CropSquare";
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined";
import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import GpsFixedIcon from "@mui/icons-material/GpsFixed";
import HelpOutlinedIcon from "@mui/icons-material/HelpOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import LastPageIcon from "@mui/icons-material/LastPage";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import LightbulbOutlinedIcon from "@mui/icons-material/LightbulbOutlined";
import LinkIcon from "@mui/icons-material/Link";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import MailOutlinedIcon from "@mui/icons-material/MailOutlined";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import OutlinedFlagIcon from "@mui/icons-material/OutlinedFlag";
import PauseIcon from "@mui/icons-material/Pause";
import PeopleOutlinedIcon from "@mui/icons-material/PeopleOutlined";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import RadioButtonUncheckedIcon from "@mui/icons-material/RadioButtonUnchecked";
import RemoveIcon from "@mui/icons-material/Remove";
import ReplayIcon from "@mui/icons-material/Replay";
import SearchIcon from "@mui/icons-material/Search";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import SkipNextIcon from "@mui/icons-material/SkipNext";
import SkipPreviousIcon from "@mui/icons-material/SkipPrevious";
import SpeedIcon from "@mui/icons-material/Speed";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import TerminalIcon from "@mui/icons-material/Terminal";
import TuneIcon from "@mui/icons-material/Tune";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VpnKeyOutlinedIcon from "@mui/icons-material/VpnKeyOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { SvgIconProps } from "@mui/material";
import type { ComponentType } from "react";
import { kase, str } from "@extended-mark/widgets";
import type { ReactWidgetProps } from "@extended-mark/react";
import { tokenOf } from "./read.js";

export const ICONS: Record<string, ComponentType<SvgIconProps>> = {
  PLAY: PlayArrowIcon,
  PAUSE: PauseIcon,
  PREV: SkipPreviousIcon,
  NEXT: SkipNextIcon,
  MORE: ExpandMoreIcon,
  LESS: ExpandLessIcon,
  FIRST: FirstPageIcon,
  LAST: LastPageIcon,
  RESET: ReplayIcon,
  CHECK: CheckIcon,
  CROSS: CloseIcon,
  PLUS: AddIcon,
  MINUS: RemoveIcon,
  UP: ArrowUpwardIcon,
  DOWN: ArrowDownwardIcon,
  LEFT: ArrowBackIcon,
  RIGHT: ArrowForwardIcon,
  BAN: BlockIcon,
  ALERT: WarningAmberIcon,
  INFO: InfoOutlinedIcon,
  HELP: HelpOutlinedIcon,
  LOCK: LockOutlinedIcon,
  UNLOCK: LockOpenIcon,
  EYE: VisibilityOutlinedIcon,
  EDIT: EditOutlinedIcon,
  SEARCH: SearchIcon,
  USER: PersonOutlinedIcon,
  USERS: PeopleOutlinedIcon,
  FILE: InsertDriveFileOutlinedIcon,
  FOLDER: FolderOutlinedIcon,
  DATABASE: StorageOutlinedIcon,
  SERVER: DnsOutlinedIcon,
  CLOUD: CloudOutlinedIcon,
  MAIL: MailOutlinedIcon,
  CLOCK: AccessTimeIcon,
  CALENDAR: CalendarTodayIcon,
  FLAG: OutlinedFlagIcon,
  TARGET: GpsFixedIcon,
  GAUGE: SpeedIcon,
  LAYERS: LayersOutlinedIcon,
  BRANCH: AccountTreeIcon,
  BOX: Inventory2OutlinedIcon,
  SQUARE: CropSquareIcon,
  CIRCLE: RadioButtonUncheckedIcon,
  DOT: FiberManualRecordIcon,
  STAR: StarBorderIcon,
  BOLT: BoltIcon,
  LINK: LinkIcon,
  KEY: VpnKeyOutlinedIcon,
  SHIELD: ShieldOutlinedIcon,
  CART: ShoppingCartOutlinedIcon,
  CHART: BarChartIcon,
  CODE: CodeIcon,
  TERMINAL: TerminalIcon,
  BELL: NotificationsNoneIcon,
  HOME: HomeOutlinedIcon,
  SETTINGS: SettingsOutlinedIcon,
  SLIDERS: TuneIcon,
  TRASH: DeleteOutlinedIcon,
  COPY: ContentCopyIcon,
  DOWNLOAD: FileDownloadOutlinedIcon,
  UPLOAD: FileUploadOutlinedIcon,
  EXPAND: OpenInFullIcon,
  LIGHTBULB: LightbulbOutlinedIcon,
  BOOK: MenuBookIcon,
};

const SIZE: Record<string, string> = { SMALL: "1em", LARGE: "1.75em" };

export function Icon({ node: { inputs: p } }: ReactWidgetProps) {
  const name = kase(p.name) ?? "DOT";
  const label = str(p.label);
  const Drawn = ICONS[name] ?? ICONS.DOT;
  return <Drawn data-part="icon" data-glyph={name} titleAccess={label || undefined} sx={{ display: "block", fontSize: SIZE[kase(p.size) ?? ""] ?? "1.25em", color: tokenOf(p.tone) ?? "inherit" }} />;
}
