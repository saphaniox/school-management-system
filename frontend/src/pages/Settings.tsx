import { useEffect, useState } from 'react';
import { Building2, CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import type { School } from '../lib/models';
import { formatDate } from '../lib/models';
import { useAuth } from '../lib/auth';
import { PageHeader, ErrorNote, Field, SearchableSelect, Spinner } from '../components/ui';
import { countryOptions, currencyOptions } from '../lib/regional-data';
import { languageOptions, timeZoneOptions, type LanguageCode } from '../lib/regional-data';
import type { GradeBand, TaxRate } from '../lib/models';
import { translateCurrent } from '../lib/translations';
import ProfileImageField from '../components/ProfileImageField';
import { removeDetachedProfileImage } from '../lib/files';

const defaultGradingBands: GradeBand[] = [
  { label: 'A', min_percent: 80 },
  { label: 'B', min_percent: 70 },
  { label: 'C', min_percent: 60 },
  { label: 'D', min_percent: 50 },
  { label: 'F', min_percent: 0 },
];

export default function Settings() {
  const { school, profile, updateLanguage } = useAuth();
  const canManage = profile?.role === 'school_owner' || profile?.role === 'school_admin';
  const [form, setForm] = useState({
    name: '',
    short_name: '',
    country: '',
    currency: '',
    timezone: '',
    week_start_day: 1,
    grading_scale: 'letter',
    grading_bands: defaultGradingBands,
    motto: '',
    address: '',
    phone: '',
    email: '',
    logo_url: '',
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taxRates, setTaxRates] = useState<TaxRate[]>([]);
  const [taxForm, setTaxForm] = useState({ name: '', rate: '', is_inclusive: false });
  const [savingTax, setSavingTax] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);

  useEffect(() => {
    if (!school) return;
    setForm({
      name: school.name,
      short_name: school.short_name ?? '',
      country: school.country,
      currency: school.currency,
      timezone: school.timezone,
      week_start_day: school.week_start_day,
      grading_scale: school.grading_scale,
      grading_bands: school.grading_bands ?? defaultGradingBands,
      motto: school.motto ?? '',
      address: school.address ?? '',
      phone: school.phone ?? '',
      email: school.email ?? '',
      logo_url: school.logo_url ?? '',
    });
    api.list.taxRates()
      .then(setTaxRates)
      .catch((err: unknown) => setError(errorMessage(err, 'Could not load tax settings.')));
  }, [school]);

  if (!school) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8 text-primary-600" />
      </div>
    );
  }

  const saveTaxRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTax(true);
    setError(null);
    try {
      const rate = await api.create.taxRate({
        name: taxForm.name,
        rate: Number(taxForm.rate),
        is_inclusive: taxForm.is_inclusive,
      });
      setTaxRates((current) => [...current, rate].sort((a, b) => a.name.localeCompare(b.name)));
      setTaxForm({ name: '', rate: '', is_inclusive: false });
    } catch (err) {
      setError(errorMessage(err, 'Could not save tax rate.'));
    } finally {
      setSavingTax(false);
    }
  };

  const setTaxRateActive = async (taxRate: TaxRate, is_active: boolean) => {
    setError(null);
    try {
      const updated = await api.update.taxRate(taxRate.id, { is_active });
      setTaxRates((current) => current.map((rate) => rate.id === updated.id ? updated : rate));
    } catch (err) {
      setError(errorMessage(err, 'Could not update tax rate.'));
    }
  };

  const saveLanguage = async (language: LanguageCode) => {
    setSavingLanguage(true);
    setError(null);
    const updateError = await updateLanguage(language);
    if (updateError) setError(updateError);
    setSavingLanguage(false);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    const payload: Partial<School> = {
      name: form.name,
      short_name: form.short_name || null,
      country: form.country,
      currency: form.currency.toUpperCase(),
      timezone: form.timezone,
      week_start_day: form.week_start_day,
      grading_scale: form.grading_scale,
      grading_bands: form.grading_bands,
      motto: form.motto || null,
      address: form.address || null,
      phone: form.phone || null,
      email: form.email || null,
      logo_url: form.logo_url || null,
    };

    try {
      await api.update.school(payload);
      await removeDetachedProfileImage(school.logo_url, payload.logo_url);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
      window.location.reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not save school settings.'));
    } finally {
      setSaving(false);
    }
  };

  const roleLabel: Record<string, string> = {
    school_owner: 'School Owner',
    school_admin: 'Administrator',
    headteacher: 'Headteacher',
    bursar: 'Bursar',
    teacher: 'Teacher',
    parent: 'Parent',
    student: 'Student',
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle={translateCurrent("Your school's profile and regional preferences.")} />

      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-lg bg-primary-50 p-2.5 text-primary-600 dark:bg-primary-900/40 dark:text-primary-300">
              <Building2 className="h-5 w-5" />
            </div>
            <h2 className="font-semibold text-slate-900 dark:text-white">{translateCurrent("School profile")}</h2>
          </div>
          <form onSubmit={save} className="space-y-4">
            {canManage && <ProfileImageField label="School logo" value={form.logo_url} onChange={(logo_url) => setForm({ ...form, logo_url })} />}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={translateCurrent("School name")}>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </Field>
              <Field label={translateCurrent("Short name")}>
                <input
                  className="input"
                  value={form.short_name}
                  onChange={(e) => setForm({ ...form, short_name: e.target.value })}
                  placeholder="e.g. SA"
                />
              </Field>
              <Field label={translateCurrent("Country")}>
                <SearchableSelect
                  className="input"
                  value={form.country}
                  options={[
                    ...(form.country && !countryOptions.some((option) => option.name === form.country)
                      ? [{ value: form.country, label: form.country }]
                      : []),
                    ...countryOptions.map((option) => ({ value: option.name, label: option.name, searchText: option.code })),
                  ]}
                  searchPlaceholder="Search countries"
                  onChange={(value) => setForm({ ...form, country: value })}
                  required
                />
              </Field>
              <Field label={translateCurrent("Currency")}>
                <SearchableSelect
                  className="input"
                  value={form.currency}
                  options={[
                    ...(form.currency && !currencyOptions.some((option) => option.code === form.currency)
                      ? [{ value: form.currency, label: `${form.currency} (current or retired code)` }]
                      : []),
                    ...currencyOptions.map((option) => ({ value: option.code, label: `${option.name} (${option.code})`, searchText: option.code })),
                  ]}
                  searchPlaceholder="Search currencies"
                  onChange={(value) => setForm({ ...form, currency: value })}
                  required
                />
              </Field>
              <Field label={translateCurrent("School time zone")}>
                <SearchableSelect
                  className="input"
                  value={form.timezone}
                  options={[
                    ...(form.timezone && !timeZoneOptions.includes(form.timezone)
                      ? [{ value: form.timezone, label: form.timezone }]
                      : []),
                    ...timeZoneOptions.map((timezone) => ({ value: timezone, label: timezone })),
                  ]}
                  searchPlaceholder="Search time zones"
                  onChange={(value) => setForm({ ...form, timezone: value })}
                  required
                />
              </Field>
              <Field label={translateCurrent("Week starts on")}>
                <select
                  className="input"
                  value={form.week_start_day}
                  onChange={(e) => setForm({ ...form, week_start_day: Number(e.target.value) })}
                >
                  <option value={0}>Sunday</option>
                  <option value={1}>Monday</option>
                  <option value={6}>Saturday</option>
                </select>
              </Field>
              <Field label={translateCurrent("Grading system")}>
                <select
                  className="input"
                  value={form.grading_scale}
                  onChange={(e) => setForm({ ...form, grading_scale: e.target.value })}
                >
                  <option value="letter">Letter grades</option>
                  <option value="percentage">Percentage</option>
                  <option value="numeric">Numeric scores only</option>
                </select>
              </Field>
              {form.grading_scale === 'letter' && (
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Grade bands</p>
                    {canManage && (
                      <button
                        type="button"
                        className="btn-secondary px-3 py-1.5 text-xs"
                        disabled={form.grading_bands.length >= 20}
                        onClick={() => {
                          const used = new Set(form.grading_bands.map((band) => band.min_percent));
                          const threshold = Array.from({ length: 101 }, (_, index) => 100 - index)
                            .find((value) => !used.has(value)) ?? 0;
                          const labels = new Set(form.grading_bands.map((band) => band.label.toLowerCase()));
                          let labelNumber = form.grading_bands.length + 1;
                          while (labels.has(`grade ${labelNumber}`)) labelNumber += 1;
                          setForm({
                            ...form,
                            grading_bands: [...form.grading_bands, { label: `Grade ${labelNumber}`, min_percent: threshold }],
                          });
                        }}
                      >
                        Add grade band
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {form.grading_bands.map((band, index) => (
                      <div key={`${band.label}-${index}`} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <Field label={translateCurrent("Grade label")}>
                          <input
                            className="input"
                            value={band.label}
                            maxLength={32}
                            onChange={(e) => setForm({
                              ...form,
                              grading_bands: form.grading_bands.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label: e.target.value } : item
                              ),
                            })}
                            disabled={!canManage}
                          />
                        </Field>
                        <Field label={translateCurrent("Minimum percentage")}>
                          <input
                            className="input"
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={band.min_percent}
                            onChange={(e) => setForm({
                              ...form,
                              grading_bands: form.grading_bands.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, min_percent: Number(e.target.value) } : item
                              ),
                            })}
                            disabled={!canManage}
                          />
                        </Field>
                        {canManage && (
                          <button
                            type="button"
                            className="btn-secondary mb-0.5 px-3 py-2 text-xs"
                            disabled={form.grading_bands.length <= 1}
                            onClick={() => setForm({
                              ...form,
                              grading_bands: form.grading_bands.filter((_, itemIndex) => itemIndex !== index),
                            })}
                          >
                            {translateCurrent("Remove")}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <Field label={translateCurrent("Motto")}>
                <input
                  className="input"
                  value={form.motto}
                  onChange={(e) => setForm({ ...form, motto: e.target.value })}
                />
              </Field>
              <Field label={translateCurrent("Phone")}>
                <input
                  className="input"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+256 700 000 000"
                />
              </Field>
              <Field label={translateCurrent("Email")}>
                <input
                  type="email"
                  className="input"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Field>
              <Field label={translateCurrent("Address")}>
                <input
                  className="input"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Field>
            </div>
            <div className="flex items-center gap-3">
              {canManage && (
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save settings'}
                </button>
              )}
              {saved && (
                <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" /> Saved
                </span>
              )}
            </div>
          </form>
        </div>

        <div className="card p-6 lg:col-span-2">
          <h2 className="font-semibold text-slate-900 dark:text-white">Tax rates</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Configure the rates your school is required to use. Tax is recorded on each invoice.
          </p>
          <div className="mt-4 space-y-2">
            {taxRates.map((rate) => (
              <div key={rate.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                <span className="text-sm text-slate-800 dark:text-slate-200">
                  {rate.name} · {Number(rate.rate)}%{rate.is_inclusive ? ' · tax inclusive' : ''}{!rate.is_active ? ' · inactive' : ''}
                </span>
                {canManage && (
                  <button
                    type="button"
                    className="btn-secondary px-3 py-1.5 text-xs"
                    onClick={() => void setTaxRateActive(rate, !rate.is_active)}
                  >
                    {rate.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </div>
            ))}
            {taxRates.length === 0 && <p className="text-sm text-slate-500">No tax rates configured.</p>}
          </div>
          {canManage && (
            <form onSubmit={saveTaxRate} className="mt-5 grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
              <Field label={translateCurrent("Tax label")}>
                <input className="input" value={taxForm.name} onChange={(e) => setTaxForm({ ...taxForm, name: e.target.value })} required />
              </Field>
              <Field label={translateCurrent("Rate (%)")}>
                <input className="input" type="number" min={0} max={100} step="0.0001" value={taxForm.rate} onChange={(e) => setTaxForm({ ...taxForm, rate: e.target.value })} required />
              </Field>
              <label className="flex h-10 items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={taxForm.is_inclusive} onChange={(e) => setTaxForm({ ...taxForm, is_inclusive: e.target.checked })} />
                Price includes tax
              </label>
              <button type="submit" className="btn-primary" disabled={savingTax}>{savingTax ? 'Saving...' : 'Add tax rate'}</button>
            </form>
          )}
        </div>

        <div className="card h-fit p-6">
          <h2 className="font-semibold text-slate-900 dark:text-white">{translateCurrent("Your account")}</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{translateCurrent("Interface language")}</dt>
              <dd className="mt-1">
                <SearchableSelect
                  className="input"
                  value={profile?.preferred_language ?? 'en'}
                  options={languageOptions.map((option) => ({ value: option.code, label: option.name, searchText: option.code }))}
                  searchPlaceholder="Search languages"
                  onChange={(value) => void saveLanguage(value as LanguageCode)}
                  disabled={savingLanguage}
                />
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{translateCurrent("School code")}</dt>
              <dd className="font-medium font-mono text-slate-900 dark:text-white">{school.school_code}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Signed in as</dt>
              <dd className="font-medium text-slate-900 dark:text-white">{profile?.full_name || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{translateCurrent("Role")}</dt>
              <dd className="font-medium text-slate-900 dark:text-white">
                {profile ? roleLabel[profile.role] ?? profile.role : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Plan</dt>
              <dd>
                <span className="badge bg-primary-100 capitalize text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                  {school.plan}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Member since</dt>
              <dd className="font-medium text-slate-900 dark:text-white">
                {formatDate(school.created_at)}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
