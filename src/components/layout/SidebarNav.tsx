"use client";

import {
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Contact,
  Handshake,
  Home,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Layers,
  Lock,
  Package,
  Plug,
  Settings,
  Skull,
  Trophy,
  UserCircle,
  Users,
} from "lucide-react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type SVGProps,
} from "react";
import { useAppNavigation } from "@/components/layout/AppNavigationProvider";
import { isSameSection } from "@/lib/navigation/section-path";
import { shouldBeginSectionNavigationFromClick } from "@/lib/navigation/should-begin-section-nav";
import { Pill } from "@/components/ui/Pill";
import { cn } from "@/lib/utils/cn";

type NavLeaf = {
  href: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  count?: number | undefined;
  exactMatch?: boolean;
};

type NavParent = {
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  matchPrefix: string;
  children: readonly NavLeaf[];
};

type NavItem = NavLeaf | NavParent;

type NavGroup = {
  label: string;
  items: readonly NavItem[];
};

function isParent(item: NavItem): item is NavParent {
  return "children" in item;
}

function NavLinkPendingWatcher({
  href,
  onSettled,
}: {
  href: string;
  onSettled: () => void;
}) {
  const { pending } = useLinkStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (pending) {
      wasPending.current = true;
      return;
    }
    if (wasPending.current) {
      wasPending.current = false;
      onSettled();
    }
  }, [pending, onSettled]);
  return null;
}

function isLeafActive(item: NavLeaf, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  if (item.exactMatch) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function SidebarNav({
  clientsCount,
  operationsCount,
  personsCount,
  hotCriticalCount,
  myTasksCount,
  isAdmin = false,
}: {
  clientsCount?: number;
  operationsCount?: number;
  personsCount?: number;
  hotCriticalCount?: number;
  myTasksCount?: number | undefined;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const hotCritDisplay =
    hotCriticalCount && hotCriticalCount > 0
      ? hotCriticalCount >= 10
        ? "9+"
        : String(hotCriticalCount)
      : null;

  const workspaceGroup: NavGroup = {
    label: "Espaço de trabalho",
    items: [
      { href: "/", label: "Hoje", icon: Home },
      {
        href: "/tasks",
        label: "Tarefas",
        icon: ListChecks,
        count: myTasksCount,
      },
      {
        href: "/task-templates",
        label: "Modelos",
        icon: Layers,
      },
      { href: "/clients", label: "Clientes", icon: Users, count: clientsCount },
      {
        href: "/operations",
        label: "Operações",
        icon: Briefcase,
        count: operationsCount,
      },
      {
        href: "/persons",
        label: "Pessoas",
        icon: Contact,
        count: personsCount,
      },
      { href: "/profile", label: "Meu perfil", icon: UserCircle, exactMatch: true },
    ],
  };

  const adminGroup: NavGroup = {
    label: "Admin",
    items: [
      { href: "/admin/dashboard", label: "Painel", icon: LayoutDashboard },
      {
        label: "Catálogos",
        icon: BookOpen,
        matchPrefix: "/catalog",
        children: [
          { href: "/catalog", label: "Vilões", icon: Skull, exactMatch: true },
          { href: "/catalog/products", label: "Produtos", icon: Package },
          { href: "/catalog/quick-wins", label: "Quick Wins", icon: Trophy },
        ],
      },
      { href: "/admin/areas", label: "Áreas", icon: Lock },
      { href: "/admin/task-statuses", label: "Status tarefas", icon: ListChecks },
      { href: "/admin/client-fields", label: "Campos cliente", icon: ListChecks },
      { href: "/admin/parceiros", label: "Parceiros", icon: Handshake },
      { href: "/admin/financeiro", label: "Financeiro", icon: Landmark },
      {
        href: "/admin/integrations",
        label: "Integrações",
        icon: Plug,
        exactMatch: true,
      },
      { href: "/admin", label: "Admin", icon: Settings, exactMatch: true },
    ],
  };

  const groups: readonly NavGroup[] = isAdmin
    ? [workspaceGroup, adminGroup]
    : [workspaceGroup];

  return (
    <nav className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <p className="font-mono text-[10px] uppercase tracking-wide text-mute-soft px-3">
            {group.label}
          </p>
          {group.items.map((item) =>
            isParent(item) ? (
              <ParentItem
                key={item.label}
                item={item}
                pathname={pathname}
              />
            ) : (
              <LeafLink
                key={item.href}
                item={item}
                pathname={pathname}
                hotCritDisplay={hotCritDisplay}
              />
            ),
          )}
        </div>
      ))}
    </nav>
  );
}

function LeafLink({
  item,
  pathname,
  hotCritDisplay,
  indent = false,
}: {
  item: NavLeaf;
  pathname: string;
  hotCritDisplay?: string | null;
  indent?: boolean;
}) {
  const {
    beginSectionNavigation,
    isNavItemActive,
    pending,
    notifyLinkTransitionSettled,
  } = useAppNavigation();
  const pathnameActive = isLeafActive(item, pathname);
  const isActive = isNavItemActive(item.href, pathnameActive);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={(event) => {
        if (shouldBeginSectionNavigationFromClick(event)) {
          beginSectionNavigation(item.href);
        }
      }}
      className={cn(
        "relative flex items-center gap-2 px-3 py-1.5 rounded-sm text-sm font-medium transition-colors",
        indent && "pl-9",
        isActive
          ? "bg-oak-50 text-oak"
          : "text-mute hover:text-ink hover:bg-surface",
        pending && isSameSection(item.href, pending.targetPath) && "ring-1 ring-oak/30",
      )}
    >
      <Icon className="w-4 h-4" strokeWidth={1.75} />
      <span>{item.label}</span>
      {item.href === "/" && hotCritDisplay && (
        <Pill variant="critical" className="ml-auto">
          {hotCritDisplay}
        </Pill>
      )}
      {item.href !== "/" && item.count != null && (
        <Pill variant="neutral" className="ml-auto">
          {item.count}
        </Pill>
      )}
      <NavLinkPendingWatcher
        href={item.href}
        onSettled={() => notifyLinkTransitionSettled(item.href)}
      />
    </Link>
  );
}

function ParentItem({
  item,
  pathname,
}: {
  item: NavParent;
  pathname: string;
}) {
  const insideSection =
    pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
  const [manuallyOpen, setManuallyOpen] = useState<boolean | null>(null);
  const isOpen = manuallyOpen ?? insideSection;
  const Icon = item.icon;
  const Chevron = isOpen ? ChevronDown : ChevronRight;

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => setManuallyOpen(!isOpen)}
        className={cn(
          "flex items-center gap-2 px-3 py-1.5 rounded-sm text-sm font-medium transition-colors w-full text-left",
          insideSection
            ? "text-ink"
            : "text-mute hover:text-ink hover:bg-surface",
        )}
        aria-expanded={isOpen}
      >
        <Icon className="w-4 h-4" strokeWidth={1.75} />
        <span>{item.label}</span>
        <Chevron
          className="w-3.5 h-3.5 ml-auto text-mute-soft"
          strokeWidth={1.75}
        />
      </button>
      {isOpen &&
        item.children.map((child) => (
          <LeafLink key={child.href} item={child} pathname={pathname} indent />
        ))}
    </div>
  );
}
