import React, { useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  ClipboardCheck,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Pencil,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';
import {
  clearAllUsersNotifications,
  clearUserNotifications,
  markNotificationsRead,
} from '../services/firestoreService';
import { AppView, BLUEPRINT_LIMITS } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LayoutProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ activeView, onNavigate, children }) => {
  const { userProfile, isAdmin, signOut, updateDisplayName } = useAuth();
  const { notifications } = useData();
  const { theme, toggleTheme } = useTheme();
  const [notifOpen, setNotifOpen] = useState(false);
  const [clearingNotifs, setClearingNotifs] = useState(false);
  const [clearingAllUsersNotifs, setClearingAllUsersNotifs] = useState(false);
  const [notifActionMsg, setNotifActionMsg] = useState<string | null>(null);
  const [clearedIds, setClearedIds] = useState<Set<string>>(() => new Set());
  const [editNameOpen, setEditNameOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const navItems = useMemo(() => {
    const items: Array<{ id: AppView; label: string; labelBn: string; icon: React.ReactNode }> = [
      { id: 'dashboard', label: 'Dashboard', labelBn: 'ড্যাশবোর্ড', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'vocabulary', label: 'Vocabulary', labelBn: 'শব্দভান্ডার', icon: <BookOpen className="w-4 h-4" /> },
      { id: 'exams', label: 'Examinations', labelBn: 'পরীক্ষাসমূহ', icon: <ClipboardCheck className="w-4 h-4" /> },
      { id: 'attempts', label: 'My Results', labelBn: 'ফলাফল', icon: <History className="w-4 h-4" /> },
      { id: 'leaderboard', label: 'Leaderboard', labelBn: 'তালিকা', icon: <Award className="w-4 h-4" /> },
    ];
    if (isAdmin) {
      items.push({
        id: 'admin',
        label: 'Admin Console',
        labelBn: 'অ্যাডমিন',
        icon: <ShieldCheck className="w-4 h-4" />,
      });
    }
    return items;
  }, [isAdmin]);

  const visibleNotifications = useMemo(() => {
    const clearedAtMs = userProfile?.lastNotifClearedAt?.toMillis?.() || 0;
    return notifications.filter((n) => {
      if (clearedIds.has(n.id)) return false;
      const createdMs = n.createdAt?.toMillis?.() || 0;
      if (clearedAtMs > 0 && createdMs > 0 && createdMs <= clearedAtMs) {
        return false;
      }
      return true;
    });
  }, [notifications, userProfile?.lastNotifClearedAt, clearedIds]);

  const unreadCount = useMemo(() => {
    const lastReadMs = Math.max(
      userProfile?.lastNotifReadAt?.toMillis?.() || 0,
      userProfile?.lastNotifClearedAt?.toMillis?.() || 0
    );
    return visibleNotifications.filter((n) => (n.createdAt?.toMillis?.() || 0) > lastReadMs).length;
  }, [visibleNotifications, userProfile?.lastNotifReadAt, userProfile?.lastNotifClearedAt]);

  const handleToggleNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      setNotifActionMsg(null);
    }
    if (next && userProfile && unreadCount > 0) {
      await markNotificationsRead(userProfile.uid).catch(() => {});
    }
  };

  const handleClearNotifications = async () => {
    if (!userProfile || visibleNotifications.length === 0 || clearingNotifs) return;
    const idsToHide = visibleNotifications.map((n) => n.id);
    setClearingNotifs(true);
    setNotifActionMsg(null);
    setClearedIds((prev) => new Set([...prev, ...idsToHide]));
    try {
      await clearUserNotifications(userProfile.uid);
      if (isAdmin) {
        setNotifActionMsg('শুধু আপনার নিজের নোটিফিকেশন ক্লিয়ার হয়েছে।');
      }
    } catch {
      setClearedIds((prev) => {
        const next = new Set(prev);
        idsToHide.forEach((id) => next.delete(id));
        return next;
      });
    } finally {
      setClearingNotifs(false);
    }
  };

  const handleClearAllUsersNotifications = async () => {
    if (!userProfile || !isAdmin || clearingAllUsersNotifs) return;
    setClearingAllUsersNotifs(true);
    setNotifActionMsg(null);
    try {
      const deletedCount = await clearAllUsersNotifications();
      await clearUserNotifications(userProfile.uid);
      setNotifActionMsg(
        deletedCount > 0
          ? `সব ইউজারের (${deletedCount}টি) নোটিফিকেশন ক্লিয়ার হয়েছে।`
          : 'সব ইউজারের নোটিফিকেশন ক্লিয়ার করা হয়েছে।'
      );
    } catch {
      setNotifActionMsg('সব ইউজারের নোটিফিকেশন ক্লিয়ার করা যায়নি।');
    } finally {
      setClearingAllUsersNotifs(false);
    }
  };

  const openEditNameModal = () => {
    setNameDraft(userProfile?.displayName || '');
    setNameError(null);
    setEditNameOpen(true);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError('Please enter your display name.');
      return;
    }
    setSavingName(true);
    setNameError(null);
    try {
      await updateDisplayName(trimmed);
      setEditNameOpen(false);
    } catch (err) {
      let msg = err instanceof Error ? err.message : 'Failed to update name.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain error message
      }
      setNameError(msg);
    } finally {
      setSavingName(false);
    }
  };

  const currentItem = navItems.find((i) => i.id === activeView) || navItems[0];

  return (
    <div className="min-h-screen bg-[#f0fdf9] dark:bg-[#07111a] text-slate-900 dark:text-slate-100 flex overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-[#0c1a27] border-r border-[#cfeae2] dark:border-[#183044] z-30">
        <div className="px-6 py-5 border-b border-[#cfeae2] dark:border-[#183044]">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="text-left cursor-pointer"
          >
            <span className="block text-lg font-bold tracking-tight text-[#0f766e] dark:text-[#14b8a6] whitespace-nowrap">
              WortLernen
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              DeutschLab · জার্মান-বাংলা
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Sidebar Navigation">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#ccfbf1]/70 dark:bg-[#14b8a6]/15 text-[#0f766e] dark:text-[#14b8a6] font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-teal-50/70 dark:hover:bg-[#132738] hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="text-[11px] text-slate-400 dark:text-slate-500 font-bengali">
                  {item.labelBn}
                </span>
              </button>
            );
          })}
        </nav>

        {userProfile && (
          <div className="p-4 border-t border-[#cfeae2] dark:border-[#183044]">
            <div className="flex items-center gap-3 mb-3">
              {userProfile.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={userProfile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-[#cfeae2] dark:border-[#183044] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0f766e] to-[#0d9488] text-white flex items-center justify-center text-sm font-semibold shrink-0">
                  {userProfile.displayName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {userProfile.displayName}
                  </p>
                  <button
                    type="button"
                    onClick={openEditNameModal}
                    aria-label="Edit display name"
                    title="Edit Name"
                    className="p-1 rounded-md text-slate-400 hover:text-[#0f766e] dark:hover:text-[#14b8a6] hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {userProfile.role.replace('_', ' ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0c1a27]/95 backdrop-blur border-b border-[#cfeae2] dark:border-[#183044]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="md:hidden text-base font-bold tracking-tight text-[#0f766e] dark:text-[#14b8a6] whitespace-nowrap">
                WortLernen
              </span>
              <span className="md:hidden text-teal-200 dark:text-[#183044]" aria-hidden="true">/</span>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 truncate">
                {currentItem.label}
              </h1>
              <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500 font-bengali">
                · {currentItem.labelBn}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0 relative">
              <PWAInstallButton />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle dark mode"
                className="p-2.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-[#14b8a6]" /> : <Moon className="w-4 h-4 text-[#0f766e]" />}
              </button>

              <button
                type="button"
                onClick={handleToggleNotifications}
                aria-label="In-app notifications"
                className="relative p-2.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-[#0f766e] to-[#0d9488] dark:from-[#14b8a6] dark:to-[#14b8a6] text-white dark:text-[#042f2e] text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                className="md:hidden p-2.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-[#132738] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-12 sm:w-96 bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-xl shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#cfeae2] dark:border-[#183044] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Notifications
                      </span>
                      <div className="flex items-center gap-2">
                        {!isAdmin && (
                          <button
                            type="button"
                            onClick={handleClearNotifications}
                            disabled={clearingNotifs || visibleNotifications.length === 0}
                            title="Clear all notifications"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            {clearingNotifs ? 'Clearing...' : 'Clear'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleClearNotifications}
                          disabled={clearingNotifs || clearingAllUsersNotifs || visibleNotifications.length === 0}
                          title="Clear only your own notifications"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium border border-[#cfeae2] dark:border-[#183044] text-slate-700 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-[#132738] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer font-bengali whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          {clearingNotifs ? 'Clearing...' : 'Clear Mine (নিজের)'}
                        </button>
                        <button
                          type="button"
                          onClick={handleClearAllUsersNotifications}
                          disabled={clearingAllUsersNotifs || clearingNotifs}
                          title="Delete notifications for all users"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer font-bengali whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          {clearingAllUsersNotifs ? 'Clearing...' : 'Clear All Users (সবার)'}
                        </button>
                      </div>
                    )}

                    {notifActionMsg && (
                      <p className="text-[11px] font-bengali text-[#0f766e] dark:text-[#14b8a6]">
                        {notifActionMsg}
                      </p>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#e2f4ee] dark:divide-[#132738]">
                    {visibleNotifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No notifications yet. Exam unlocks and published grades appear here.
                      </div>
                    ) : (
                      visibleNotifications.slice(0, 15).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.linkView && ['dashboard', 'vocabulary', 'exams', 'attempts', 'leaderboard'].includes(n.linkView)) {
                              onNavigate(n.linkView as AppView);
                            }
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-teal-50/60 dark:hover:bg-[#132738] transition-colors cursor-pointer"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                            {n.message}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
                            {n.createdAt?.toDate ? n.createdAt.toDate().toLocaleString() : 'Just now'}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0c1a27]/95 backdrop-blur border-t border-[#cfeae2] dark:border-[#183044] flex items-stretch justify-between px-1 pb-safe h-16"
      >
        {navItems.map((item) => {
          const active = activeView === item.id;
          const shortLabel =
            item.label === 'Dashboard'
              ? 'Home'
              : item.label === 'Vocabulary'
              ? 'Words'
              : item.label === 'Examinations'
              ? 'Exams'
              : item.label === 'My Results'
              ? 'Results'
              : item.label === 'Leaderboard'
              ? 'Ranks'
              : 'Admin';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex-1 min-w-0 flex flex-col items-center justify-center min-h-[44px] px-1 py-1.5 rounded-lg transition-colors cursor-pointer ${
                active
                  ? 'text-[#0f766e] dark:text-[#14b8a6] bg-[#ccfbf1]/60 dark:bg-[#14b8a6]/15 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium mt-1 truncate max-w-full">
                {shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Edit Display Name Modal */}
      {editNameOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#07111a]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-name-modal-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#0c1a27] border border-[#cfeae2] dark:border-[#183044] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#cfeae2] dark:border-[#183044] flex items-center justify-between">
              <div>
                <h3
                  id="edit-name-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Edit Your Name
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-bengali mt-0.5">
                  আপনার প্রোফাইল ও লিডারবোর্ডের নাম পরিবর্তন করুন
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditNameOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-teal-50 dark:hover:bg-[#132738] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveName} className="p-5 space-y-4">
              {nameError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {nameError}
                </div>
              )}

              <div>
                <label
                  htmlFor="display-name-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="display-name-input"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Enter your name"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#cfeae2] dark:border-[#183044] bg-[#f0fdf9]/60 dark:bg-[#07111a] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0d9488] dark:focus:ring-[#14b8a6]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditNameOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#cfeae2] dark:border-[#183044] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-teal-50/70 dark:hover:bg-[#132738] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#0f766e] to-[#0d9488] hover:from-[#115e59] hover:to-[#0f766e] disabled:opacity-50 text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  {savingName ? 'Saving...' : 'Save Name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
