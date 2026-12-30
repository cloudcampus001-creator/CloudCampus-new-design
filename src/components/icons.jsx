/* The app's icons: Font Awesome solid. vite.config.js points 'lucide-react' here,
   so every existing import picks these up. Add new names to the list below. */
import React from 'react';
import {
  faArrowUp, faBookmark, faEarthAfrica, faThumbsUp,
  faCommentDots, faHeart, faMicrophone, faShare, faShieldHalved, faThumbtack,
  faArrowLeft,
  faArrowRight,
  faArrowTrendDown,
  faArrowTrendUp,
  faArrowUpRightFromSquare,
  faArrowsRotate,
  faAward,
  faBars,
  faBell,
  faBolt,
  faBook,
  faBookBookmark,
  faBookOpen,
  faBookOpenReader,
  faBoxArchive,
  faBuilding,
  faBullhorn,
  faCalculator,
  faCalendar,
  faCalendarCheck,
  faCalendarDays,
  faCamera,
  faChartSimple,
  faCheck,
  faCheckDouble,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faChevronUp,
  faCircleCheck,
  faCircleDot,
  faCircleExclamation,
  faCircleInfo,
  faCircleNotch,
  faCirclePause,
  faCirclePlay,
  faCircleXmark,
  faCity,
  faClipboardList,
  faClock,
  faClockRotateLeft,
  faCloud,
  faCode,
  faCommentMedical,
  faCopy,
  faDownload,
  faEllipsis,
  faEnvelope,
  faEye,
  faEyeSlash,
  faFileCircleCheck,
  faFileLines,
  faFilter,
  faFlag,
  faFlask,
  faFloppyDisk,
  faGavel,
  faGear,
  faGraduationCap,
  faHashtag,
  faHouse,
  faImage,
  faKey,
  faLanguage,
  faLayerGroup,
  faListOl,
  faLocationArrow,
  faLocationDot,
  faLock,
  faLockOpen,
  faMagnifyingGlass,
  faMagnifyingGlassMinus,
  faMagnifyingGlassPlus,
  faMessage,
  faMinus,
  faMoon,
  faPalette,
  faPaperPlane,
  faPaperclip,
  faPenNib,
  faPencil,
  faPhone,
  faPlugCircleXmark,
  faPlus,
  faPrint,
  faRightFromBracket,
  faRobot,
  faRotateLeft,
  faScaleBalanced,
  faSchool,
  faShield,
  faSliders,
  faSquareCheck,
  faStar,
  faSun,
  faTable,
  faTableList,
  faToggleOff,
  faToggleOn,
  faTowerBroadcast,
  faTrashCan,
  faTriangleExclamation,
  faTrophy,
  faUpload,
  faUser,
  faUserCheck,
  faUserGroup,
  faUserXmark,
  faUsers,
  faWandMagicSparkles,
  faWifi,
  faXmark,
} from '@fortawesome/free-solid-svg-icons';

const make = (def) => {
  const [width, height, , , path] = def.icon;
  return React.forwardRef(({ size, className, strokeWidth, color, style, ...props }, ref) => (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`}
      width={size || 24} height={size || 24} fill="currentColor" overflow="visible" className={className}
      style={color ? { color, ...style } : style}
      aria-hidden={props['aria-label'] ? undefined : true} focusable="false" {...props}>
      {[].concat(path).map((d) => <path key={d.slice(0, 24)} d={d} />)}
    </svg>
  ));
};

export const AlertCircle = make(faCircleExclamation);
export const AlertTriangle = make(faTriangleExclamation);
export const Archive = make(faBoxArchive);
export const ArrowLeft = make(faArrowLeft);
export const ArrowRight = make(faArrowRight);
export const Award = make(faAward);
export const BarChart3 = make(faChartSimple);
export const Bell = make(faBell);
export const Book = make(faBook);
export const BookMarked = make(faBookBookmark);
export const BookOpen = make(faBookOpen);
export const Bot = make(faRobot);
export const Building = make(faBuilding);
export const Building2 = make(faCity);
export const Calculator = make(faCalculator);
export const Calendar = make(faCalendar);
export const CalendarClock = make(faCalendarCheck);
export const CalendarDays = make(faCalendarDays);
export const Camera = make(faCamera);
export const Check = make(faCheck);
export const CheckCheck = make(faCheckDouble);
export const CheckCircle = make(faCircleCheck);
export const CheckCircle2 = make(faCircleCheck);
export const CheckSquare = make(faSquareCheck);
export const ChevronDown = make(faChevronDown);
export const ChevronLeft = make(faChevronLeft);
export const ChevronRight = make(faChevronRight);
export const ChevronUp = make(faChevronUp);
export const Circle = make(faCircleDot);
export const ClipboardList = make(faClipboardList);
export const Clock = make(faClock);
export const Cloud = make(faCloud);
export const Code2 = make(faCode);
export const Copy = make(faCopy);
export const Download = make(faDownload);
export const ExternalLink = make(faArrowUpRightFromSquare);
export const Eye = make(faEye);
export const FileCheck = make(faFileCircleCheck);
export const FileDigit = make(faFileLines);
export const FileText = make(faFileLines);
export const Filter = make(faFilter);
export const Flag = make(faFlag);
export const FlaskConical = make(faFlask);
export const Gavel = make(faGavel);
export const GraduationCap = make(faGraduationCap);
export const Hash = make(faHashtag);
export const History = make(faClockRotateLeft);
export const Home = make(faHouse);
export const House = make(faHouse);
export const Image = make(faImage);
export const Info = make(faCircleInfo);
export const Key = make(faKey);
export const Languages = make(faLanguage);
export const Layers = make(faLayerGroup);
export const LayoutList = make(faTableList);
export const Library = make(faBookOpenReader);
export const ListOrdered = make(faListOl);
export const Loader2 = make(faCircleNotch);
export const Lock = make(faLock);
export const LogOut = make(faRightFromBracket);
export const Mail = make(faEnvelope);
export const MapPin = make(faLocationDot);
export const Megaphone = make(faBullhorn);
export const Menu = make(faBars);
export const MessageSquare = make(faMessage);
export const MessageSquarePlus = make(faCommentMedical);
export const Minus = make(faMinus);
export const Moon = make(faMoon);
export const MoreHorizontal = make(faEllipsis);
export const Navigation = make(faLocationArrow);
export const Palette = make(faPalette);
export const Paperclip = make(faPaperclip);
export const PauseCircle = make(faCirclePause);
export const PenLine = make(faPenNib);
export const Pencil = make(faPencil);
export const Phone = make(faPhone);
export const PlayCircle = make(faCirclePlay);
export const Plus = make(faPlus);
export const Printer = make(faPrint);
export const Radio = make(faTowerBroadcast);
export const RefreshCw = make(faArrowsRotate);
export const RotateCcw = make(faRotateLeft);
export const Save = make(faFloppyDisk);
export const Scale = make(faScaleBalanced);
export const School = make(faSchool);
export const Search = make(faMagnifyingGlass);
export const Send = make(faPaperPlane);
export const Settings2 = make(faSliders);
export const Settings = make(faGear);
export const Shield = make(faShield);
export const Sparkles = make(faWandMagicSparkles);
export const Star = make(faStar);
export const Sun = make(faSun);
export const Table2 = make(faTable);
export const ToggleLeft = make(faToggleOff);
export const ToggleRight = make(faToggleOn);
export const Trash2 = make(faTrashCan);
export const TrendingDown = make(faArrowTrendDown);
export const TrendingUp = make(faArrowTrendUp);
export const Trophy = make(faTrophy);
export const Unlock = make(faLockOpen);
export const Upload = make(faUpload);
export const User = make(faUser);
export const UserCheck = make(faUserCheck);
export const UserX = make(faUserXmark);
export const Users = make(faUsers);
export const UsersRound = make(faUserGroup);
export const Wifi = make(faWifi);
export const WifiOff = make(faPlugCircleXmark);
export const X = make(faXmark);
export const XCircle = make(faCircleXmark);
export const Zap = make(faBolt);
export const ZoomIn = make(faMagnifyingGlassPlus);
export const ZoomOut = make(faMagnifyingGlassMinus);
export const BellRing = make(faBell);
export const Heart = make(faHeart);
export const MessageSquareText = make(faCommentDots);
export const Mic = make(faMicrophone);
export const Pin = make(faThumbtack);
export const Share2 = make(faShare);
export const ShieldCheck = make(faShieldHalved);
export const ThumbsUp = make(faThumbsUp);
export const ArrowUp = make(faArrowUp);
export const Bookmark = make(faBookmark);
export const Globe = make(faEarthAfrica);
export const ImagePlus = make(faImage);
export const EyeOff = make(faEyeSlash);
