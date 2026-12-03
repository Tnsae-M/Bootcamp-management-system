import React, { useState } from 'react';
import {
  User,
  Mail,
  School,
  Send,
  Shield,
  Loader2,
  CheckCircle2,
  Building,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { updateProfile } from '@/features/auth/authSlice';
import { PageHeader } from '@/components/common/PageHeader';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type EditableFieldKey =
  | 'fullName'
  | 'email'
  | 'universityId'
  | 'department'
  | 'telegramUsername';

interface ProfileFieldConfig {
  key: EditableFieldKey;
  label: string;
  icon: React.ReactNode;
  placeholder: string;
  type?: string;
  formatDisplay?: (val?: string | null) => string;
}

const PROFILE_FIELDS: ProfileFieldConfig[] = [
  {
    key: 'fullName',
    label: 'Full Name',
    icon: <User className="h-4 w-4" />,
    placeholder: 'Enter your full name',
  },
  {
    key: 'email',
    label: 'Email Address',
    icon: <Mail className="h-4 w-4" />,
    placeholder: 'Enter your email address',
    type: 'email',
  },
  {
    key: 'universityId',
    label: 'University ID',
    icon: <School className="h-4 w-4" />,
    placeholder: 'e.g. UGR/1234/16',
  },
  {
    key: 'department',
    label: 'Department',
    icon: <Building className="h-4 w-4" />,
    placeholder: 'e.g. Computer Science & Engineering',
  },
  {
    key: 'telegramUsername',
    label: 'Telegram Handle',
    icon: <Send className="h-4 w-4" />,
    placeholder: 'username (without @)',
    formatDisplay: (val) => (val ? `@${val.replace(/^@+/, '')}` : 'Not provided'),
  },
];

export default function GuestProfile() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [editingField, setEditingField] = useState<EditableFieldKey | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [savingField, setSavingField] = useState(false);

  const startEditing = (field: EditableFieldKey) => {
    const raw = user?.[field] ?? '';
    setEditingField(field);
    setDraftValue(String(raw));
  };

  const cancelEditing = () => {
    setEditingField(null);
    setDraftValue('');
  };

  const handleSaveField = async (e: React.FormEvent, field: EditableFieldKey) => {
    e.preventDefault();
    const trimmed = draftValue.trim();

    if ((field === 'fullName' || field === 'email') && !trimmed) {
      toast.error(`${field === 'fullName' ? 'Full name' : 'Email address'} cannot be empty`);
      return;
    }

    setSavingField(true);
    try {
      await dispatch(updateProfile({ [field]: trimmed })).unwrap();
      toast.success('Profile updated');
      setEditingField(null);
      setDraftValue('');
    } catch (err: any) {
      toast.error(typeof err === 'string' ? err : 'Failed to update profile');
    } finally {
      setSavingField(false);
    }
  };

  const userRoles = user?.roles ?? ['GUEST'];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Profile"
        description="View and update your personal details and university affiliation"
      />

      <div className="max-w-3xl">
        <Card className="border-[var(--border)] shadow-xs">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary)] text-lg font-bold text-[var(--primary-foreground)]">
                {user?.fullName?.[0] ?? user?.email?.[0]?.toUpperCase() ?? 'U'}
              </div>
              <div>
                <CardTitle className="text-xl font-bold">
                  {user?.fullName || 'User Profile'}
                </CardTitle>
                <CardDescription className="text-xs text-[var(--muted-foreground)]">
                  {user?.email}
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="divide-y divide-[var(--border)]">
              {PROFILE_FIELDS.map((field) => {
                const isEditing = editingField === field.key;
                const rawVal = user?.[field.key];
                const displayVal = field.formatDisplay
                  ? field.formatDisplay(rawVal)
                  : rawVal || 'Not provided';

                return (
                  <div
                    key={field.key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div className="flex items-center gap-2 text-[var(--muted-foreground)] text-xs shrink-0">
                      {field.icon}
                      <span>{field.label}</span>
                    </div>

                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleSaveField(e, field.key)}
                        className="flex items-center gap-1.5 w-full sm:w-80"
                      >
                        <Input
                          type={field.type || 'text'}
                          value={draftValue}
                          placeholder={field.placeholder}
                          onChange={(e) => setDraftValue(e.target.value)}
                          disabled={savingField}
                          autoFocus
                          className="h-8 text-xs"
                        />
                        <Button
                          type="submit"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          disabled={savingField}
                          aria-label={`Save ${field.label}`}
                        >
                          {savingField ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 shrink-0"
                          onClick={cancelEditing}
                          disabled={savingField}
                          aria-label={`Cancel editing ${field.label}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[var(--foreground)]">
                          {displayVal}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                          onClick={() => startEditing(field.key)}
                          aria-label={`Edit ${field.label}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between py-3 text-sm">
                <div className="flex items-center gap-2 text-[var(--muted-foreground)] text-xs">
                  <Shield className="h-4 w-4" />
                  <span>Email Verification</span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-600 dark:text-green-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {user?.isEmailVerified ? 'Verified' : 'Pending'}
                </span>
              </div>

              <div className="py-3 text-sm space-y-2">
                <div className="flex items-center gap-2 text-[var(--muted-foreground)] text-xs">
                  <Shield className="h-4 w-4" />
                  <span>Assigned Permissions & Roles</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {userRoles.map((role) => (
                    <StatusBadge key={role} status={role} />
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
