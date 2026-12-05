// lib/nav-config.ts
import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  Wrench,
  ClipboardList,
  Wallet,
  Gavel,
  BarChart3,
  ListPlus,
  Star,
  Bell,
  Ticket,
  Percent,
  Megaphone,
  Type,
  ListOrdered,
  Map,
  Tags,
  Settings,
  UserCog,
  LifeBuoy,
  Briefcase,
  FileText,
  Globe,
} from 'lucide-react'
import type { AdminRole } from '@/lib/auth/rbac'

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  allowedRoles: AdminRole[]
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/',
    icon: LayoutDashboard,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE', 'SUPPORT'],
  },
  {
    label: 'Worker Verification',
    href: '/workers/verification',
    icon: ShieldCheck,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Users',
    href: '/users',
    icon: Users,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Workers',
    href: '/workers',
    icon: Wrench,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Bookings',
    href: '/bookings',
    icon: ClipboardList,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Payments & Finance',
    href: '/payments',
    icon: Wallet,
    allowedRoles: ['SUPER_ADMIN', 'FINANCE'],
  },
  {
    label: 'Disputes & Refunds',
    href: '/disputes',
    icon: Gavel,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Analytics',
    href: '/analytics',
    icon: BarChart3,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE'],
  },
  {
    label: 'Waitlist',
    href: '/waitlist',
    icon: ListPlus,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Support Inbox',
    href: '/support',
    icon: LifeBuoy,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Careers',
    href: '/careers',
    icon: Briefcase,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Forms',
    href: '/forms',
    icon: FileText,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Website',
    href: '/website',
    icon: Globe,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Reviews & Ratings',
    href: '/reviews',
    icon: Star,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'SUPPORT'],
  },
  {
    label: 'Notifications',
    href: '/notifications',
    icon: Bell,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Coupons',
    href: '/coupons',
    icon: Ticket,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE', 'SUPPORT'],
  },
  {
    label: 'Promotions',
    href: '/promotions',
    icon: Percent,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE', 'SUPPORT'],
  },
  {
    label: 'Promo Banners',
    href: '/marketing/banners',
    icon: Megaphone,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE', 'SUPPORT'],
  },
  {
    label: 'Font Library',
    href: '/settings/brand/fonts',
    icon: Type,
    allowedRoles: ['SUPER_ADMIN', 'OPS', 'FINANCE', 'SUPPORT'],
  },
  {
    label: 'Ranking',
    href: '/settings/ranking',
    icon: ListOrdered,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Live Map',
    href: '/map',
    icon: Map,
    allowedRoles: ['SUPER_ADMIN', 'OPS'],
  },
  {
    label: 'Categories & Pricing',
    href: '/categories',
    icon: Tags,
    allowedRoles: ['SUPER_ADMIN'],
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: Settings,
    allowedRoles: ['SUPER_ADMIN'],
  },
  {
    label: 'Admin users',
    href: '/settings/admins',
    icon: UserCog,
    allowedRoles: ['SUPER_ADMIN'],
  },
]