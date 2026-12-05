import React, { useEffect, useState } from 'react';
import {
  Users,
  Mail,
  Send,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { enrollmentsService } from '@/services/enrollments.service';
import { groupsService } from '@/services/groups.service';
import { useAppSelector } from '@/app/hooks';
import { filterActiveStudentEnrollments, buildTelegramUrl } from '@/utils/scope';
import { Group, GroupMember, Enrollment } from '@/types';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

function MemberContactCard({
  member,
  isMe,
  isExpanded,
  onToggle,
}: {
  member: GroupMember;
  isMe: boolean;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  const email = member.user?.email;
  const rawTelegram = member.user?.telegramUsername?.trim().replace(/^@+/, '') || '';
  const telegramHref = buildTelegramUrl(member.user?.telegramUsername);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3 text-xs transition-colors hover:border-[var(--primary)]/40">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          aria-expanded={isExpanded}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-bold text-[var(--accent-foreground)]">
            {member.user?.fullName?.[0] || 'S'}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[var(--foreground)] truncate">
              {member.user?.fullName || 'Student'} {isMe && '(You)'}
            </p>
            <p className="text-[11px] text-[var(--muted-foreground)] truncate">
              {member.isLeader ? 'Group Leader' : 'Group Member'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggle}
          aria-label={isExpanded ? 'Hide contact info' : 'Show contact info'}
          aria-expanded={isExpanded}
          title={isExpanded ? 'Hide contact info' : 'Show contact info'}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:border-[var(--primary)]/50 transition-colors"
        >
          {isExpanded ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>

      {isExpanded && (
        <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] space-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 text-[var(--muted-foreground)] min-w-0">
            <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
            {email ? (
              <a
                href={`mailto:${email}`}
                className="truncate text-[var(--foreground)] hover:underline"
              >
                {email}
              </a>
            ) : (
              <span>Email not available</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[var(--muted-foreground)] min-w-0">
            <Send className="h-3.5 w-3.5 shrink-0 text-sky-500" />
            {telegramHref ? (
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                @{rawTelegram}
              </a>
            ) : (
              <span>Telegram not linked</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentGroups() {
  const currentUser = useAppSelector((s) => s.auth.user);
  const [groups, setGroups] = useState<Group[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedBootcampId, setSelectedBootcampId] = useState<string>('');
  const [expandedMemberKeys, setExpandedMemberKeys] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [loadingGroups, setLoadingGroups] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadGroupsForBootcamp = async (bootcampId: string) => {
    setLoadingGroups(true);
    setExpandedMemberKeys({});
    try {
      const groupList = await groupsService.getGroupsByBootcamp(bootcampId);
      setGroups(groupList);
    } catch {
      toast.error('Failed to load Group allocations');
      setGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const enrList = await enrollmentsService.getMyEnrollments();
      const activeEnrollments = filterActiveStudentEnrollments(enrList);
      setEnrollments(activeEnrollments);

      if (activeEnrollments.length > 0) {
        const firstBcId = activeEnrollments[0].bootcampId;
        setSelectedBootcampId(firstBcId);
        const groupList = await groupsService.getGroupsByBootcamp(firstBcId);
        setGroups(groupList);
      } else {
        setGroups([]);
      }
    } catch {
      toast.error('Failed to load Group allocations');
    } finally {
      setLoading(false);
    }
  };

  const handleBootcampChange = (nextBootcampId: string) => {
    setSelectedBootcampId(nextBootcampId);
    loadGroupsForBootcamp(nextBootcampId);
  };

  const toggleMemberContact = (key: string) => {
    setExpandedMemberKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const myGroup = groups.find((g) =>
    g.members?.some((m) => m.userId === currentUser?.id || m.userId === currentUser?._id)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Groups & Capstone Members"
        action={
          enrollments.length > 1 ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--muted-foreground)]">Bootcamp:</span>
              <select
                aria-label="Select Bootcamp"
                value={selectedBootcampId}
                onChange={(e) => handleBootcampChange(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
              >
                {enrollments.map((enr) => (
                  <option key={enr.bootcampId} value={enr.bootcampId}>
                    {enr.bootcamp?.title || enr.bootcamp?.name || enr.bootcampId}
                  </option>
                ))}
              </select>
            </div>
          ) : null
        }
      />

      {loading || loadingGroups ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : enrollments.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title="No Active Bootcamp Enrollment"
          description="You are not currently enrolled in any active Bootcamp with Capstone Groups."
        />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title="No Groups Formed Yet"
          description="Division instructors have not finalized Group allocations for this Bootcamp."
        />
      ) : (
        <div className="space-y-6">
          {/* My Assigned Group Banner if found */}
          {myGroup ? (
            <Card className="border-[var(--primary)]/40 bg-gradient-to-r from-blue-500/5 to-transparent">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--primary)] px-2.5 py-0.5 text-xs font-semibold text-[var(--primary-foreground)]">
                    <Sparkles className="h-3 w-3" />
                    Your Group
                  </span>
                </div>
                <CardTitle className="text-2xl font-bold">{myGroup.name}</CardTitle>
                <CardDescription className="text-xs text-[var(--muted-foreground)]">
                  Capstone Project Group — click a card or eye icon to view contact details
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)] mb-2">
                    Group Members ({myGroup.members?.length || 0})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {myGroup.members?.map((member, i) => {
                      const key = `my-${member.id || member.userId || i}`;
                      const isMe = member.userId === currentUser?.id || member.userId === currentUser?._id;
                      return (
                        <MemberContactCard
                          key={key}
                          member={member}
                          isMe={isMe}
                          isExpanded={Boolean(expandedMemberKeys[key])}
                          onToggle={() => toggleMemberContact(key)}
                        />
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-400">
              <p className="font-semibold mb-0.5">Not Assigned to a Group</p>
              <p>You have not been assigned to a Capstone Group yet. Contact your Bootcamp instructor for placement.</p>
            </div>
          )}

          {/* All Bootcamp Groups */}
          <div>
            <h3 className="text-base font-bold mb-3 text-[var(--foreground)]">Bootcamp Groups</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groups.map((g) => (
                <Card key={g.id}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-bold">{g.name}</CardTitle>
                    <CardDescription className="text-xs text-[var(--muted-foreground)]">
                      {g.members?.length || 0} enrolled Students
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-xs space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {g.members?.map((m, idx) => {
                        const key = `cat-${g.id}-${m.id || m.userId || idx}`;
                        const isMe = m.userId === currentUser?.id || m.userId === currentUser?._id;
                        return (
                          <MemberContactCard
                            key={key}
                            member={m}
                            isMe={isMe}
                            isExpanded={Boolean(expandedMemberKeys[key])}
                            onToggle={() => toggleMemberContact(key)}
                          />
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
