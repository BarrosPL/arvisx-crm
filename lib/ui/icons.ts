/**
 * Canonical icon map. Toda feature importa daqui — não direto de @phosphor-icons/react.
 * ADR-05 (Spec 09 §12). Permite swap futuro sem big-bang refactor.
 *
 * Re-exporting from `@phosphor-icons/react/dist/ssr` so Server Components can
 * render icons without forcing the entire CSR React-context module client-side.
 * Client Components still get fully interactive icons (size/weight/color).
 */

export {
  // Vix: a condução da implantação (trilha, cartão de guia, fechamento).
  // `AddressBook` também é do Vix, mas sai mais abaixo (#5011, upstream):
  // exportar duas vezes é erro de compilação.
  BookOpenText,
  ChatCircleDots,
  Confetti,
  MagicWand,
  ChatCircleText,
  NavigationArrow,
  SunHorizon,
  WarningCircle,
  // Vix: os cartões do HUD (saúde do sistema, sugestões do "O que posso pedir").
  Heartbeat,
  ArrowElbowDownRight,
  // Órbita (2ª passada): o "sliders" do protótipo (filtros e ajustes);
  // o SlidersHorizontal já vem mais abaixo (painel do contato no Inbox).
  Sliders,
  // navigation (inbox icon = Tray in Phosphor)
  Tray as Inbox,
  ListChecks,
  Plugs,
  PlugsConnected,
  QrCode,
  Kanban,
  Users,
  UsersThree,
  Storefront,
  Robot,
  Sparkle,
  ShieldCheck,
  ShieldWarning,
  Gear,
  House,
  // admin platform
  Buildings,
  FlowArrow,
  ChatsCircle,
  ClipboardText,
  Scales,
  Gauge,
  WifiSlash,
  Clock,
  // marca da instalação (o revendedor troca nome e cor do produto)
  Palette,
  // aparência da organização (template visual, Configurações › Aparência)
  PaintBrush,
  // anúncios (Análise → Meta Ads). Megaphone e não outro ChartX: os dois
  // vizinhos do grupo já são gráficos (ChartBar em Desempenho, ChartLineUp em
  // Evolução da IA), e um terceiro gráfico deixaria as três linhas do menu
  // indistinguíveis de relance. Mesma família Phosphor, mesmo peso.
  Megaphone,
  // Vendas (Análise › Vendas): o cifrão separa a tela de dinheiro das telas
  // de gráfico vizinhas (Desempenho usa ChartBar).
  CurrencyDollar,
  // health dashboard
  WifiHigh,
  Brain,
  ArrowsClockwise,
  Dot,
  // actions
  ArrowBendUpLeft,
  // encaminhar (#2835): a seta espelhada do "Responder" — mesma família,
  // mesmo peso, para os dois gestos da bolha lerem como par.
  ArrowBendUpRight,
  // videochamada (#2440): ícone de câmera, não Video (que no Phosphor é a
  // janela de player) — junto do Phone do DialButton, a família é a mesma.
  VideoCamera,
  List,
  Bell,
  BellSlash,
  DeviceMobile,
  EnvelopeSimple,
  PaperPlaneTilt,
  Smiley,
  Fire,
  Voicemail,
  Waveform,
  XCircle,
  Check,
  Checks,
  X,
  Plus,
  Trash,
  PencilSimple,
  MagnifyingGlass,
  Pause,
  Play,
  SkipForward,
  Copy,
  DownloadSimple,
  // contato que sai do CRM para a agenda do celular (#5011)
  AddressBook,
  Archive,
  // origem de uma captação de formulário (página, IP, link para o lead)
  Globe,
  ArrowSquareOut,
  Tray,
  // feedback
  CheckCircle,
  Warning,
  WarningOctagon,
  Info,
  CircleNotch,
  // lgpd
  Scales as ScalesSimple,
  Eye,
  EyeSlash,
  ChartBar,
  ClockCountdown,
  // painéis de evolução / aprendizado
  ChartLineUp,
  Lightbulb,
  // theme
  Sun,
  Moon,
  MonitorPlay,
  // conversation
  ChatCircle,
  WhatsappLogo,
  InstagramLogo,
  // A rede do comentário na fila de aprovação (página do Facebook).
  FacebookLogo,
  MessengerLogo,
  TelegramLogo,
  ChatText,
  TiktokLogo,
  YoutubeLogo,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneX,
  Paperclip,
  Microphone,
  MicrophoneSlash,
  SpeakerHigh,
  SpeakerSlash,
  Stop,
  ThumbsDown,
  ThumbsUp,
  Image as ImageIcon,
  ImageSquare,
  MusicNote,
  Note,
  FileText,
  Lock,
  LockOpen,
  Receipt,
  Tag,
  ToggleLeft,
  Question,
  Keyboard,
  // followup flow builder (Task 6.2)
  GitBranch,
  Flag,
  TreeStructure,
  // reordenar por arrastar e soltar (#3244): a alça da lista de respostas rápidas
  DotsSixVertical as DragHandle,
  // misc
  DotsThree,
  CaretDown,
  CaretUp,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretLeft,
  CaretRight,
  ArrowRight,
  SignOut,
  WebhooksLogo,
  PuzzlePiece,
  UploadSimple,
  Signpost,
  // atualização de versão
  ArrowCircleUp,
  // navegação agrupada (registro em lib/navigation/registry.ts)
  Funnel,
  BookOpen,
  Key,
  UserCircle,
  ClockCounterClockwise,
  // inbox no celular: voltar para a lista e abrir a ficha do contato
  IdentificationCard,
  // agenda (o barril não tinha NENHUM ícone de calendário até aqui)
  CalendarBlank,
  CalendarDots,
  CalendarPlus,
  CalendarX,
  CalendarCheck,
  GoogleLogo,
  MapPin,
  ArrowsOutSimple,
  ArrowsInSimple,
  // Construtor de cadências — mesma família da interface. (`Lightning` já sai
  // abaixo, com o painel do Vix: exportar duas vezes é erro de compilação.)
  Hourglass, HandPalm, Minus, StopCircle, CheckSquare, ArrowLeft,
  // /admin/modulos: módulo opcional com tabela própria (ADR-0002)
  Stack,
  // atalhos do card (#3487): carrinho do app de pedidos e o link genérico.
  // `LinkSimple` entra apelidado de `LinkIcon` porque `Link` é o do `next/link`
  // em quase toda tela — dois identificadores iguais no mesmo import seriam
  // erro de compilação na primeira tela que precisasse dos dois.
  ShoppingCart,
  LinkSimple as LinkIcon,
  // painel do Vix (HUD): enviar, cartão de ação e convite do próximo passo
  ArrowUp,
  // lista de Funis (fidelidade): subir e descer o funil, como o protótipo
  ArrowDown,
  Lightning,
  RocketLaunch,
  // painel do contato no Inbox (protótipo): "Personalizar lateral" e a
  // linha "Carteira" da seção Contato.
  SlidersHorizontal,
  User,
  // grupo Análise como no protótipo (#/analise): cédula, troféu, carteira,
  // estrela e pulso.
  Money,
  Trophy,
  Wallet,
  Star,
  Pulse,
  // Vix: "Diagnóstico completo" no rodapé do HUD.
  Stethoscope,
  // Hub da IA (fidelidade ia-vix): os ícones dos cartões do protótipo `#/ia`.
  StarFour,
  Path,
  ArrowClockwise,
  ListBullets,
  Book,
  Cpu,
  Hand,
  // Módulo Financeiro (fase 1): as abas e os cartões do protótipo `financeiro/`.
  SquaresFour,
  ArrowCircleDown,
  CurrencyCircleDollar,
  Truck,
  Bank,
  HandCoins,
  SortAscending,
} from "@phosphor-icons/react/dist/ssr";
