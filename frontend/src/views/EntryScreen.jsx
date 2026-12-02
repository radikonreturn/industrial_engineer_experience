import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_INDUSTRY_ID,
  INDUSTRIES,
  isValidIndustryId,
} from '../config/industries';
import { validateUsername } from '../utils/session';
import { useI18n } from '../i18n/I18nProvider';
import IndustryVisual from '../components/IndustryVisual';
import LanguageToggle from '../components/LanguageToggle';

export default function EntryScreen({
  initialUsername = '',
  initialIndustry = DEFAULT_INDUSTRY_ID,
  industries = INDUSTRIES,
  isEntering = false,
  onEnterFactory,
}) {
  const { t } = useI18n();
  const [username, setUsername] = useState(initialUsername);
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState(
    isValidIndustryId(initialIndustry) ? initialIndustry : DEFAULT_INDUSTRY_ID
  );
  const [usernameError, setUsernameError] = useState('');
  const [industryError, setIndustryError] = useState('');
  const cardRefs = useRef([]);

  const handleUsernameChange = (e) => {
    setUsername(e.target.value);
    if (!usernameTouched) {
      setUsernameTouched(true);
    }
    if (usernameError) {
      setUsernameError('');
    }
  };

  const handleUsernameBlur = () => {
    if (!usernameTouched) return;
    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameError(validation.error);
    }
  };

  const handleSelectIndustry = (industryId) => {
    if (isEntering) return;
    setSelectedIndustry(industryId);
    if (industryError) {
      setIndustryError('');
    }
  };

  const handleIndustryKeyDown = (e, currentIndex) => {
    if (isEntering || industries.length === 0) return;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % industries.length;
      const nextIndustry = industries[nextIndex];
      if (nextIndustry) {
        handleSelectIndustry(nextIndustry.id);
        cardRefs.current[nextIndex]?.focus();
      }
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex =
        (currentIndex - 1 + industries.length) % industries.length;
      const prevIndustry = industries[prevIndex];
      if (prevIndustry) {
        handleSelectIndustry(prevIndustry.id);
        cardRefs.current[prevIndex]?.focus();
      }
      return;
    }

    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const currentIndustry = industries[currentIndex];
      if (currentIndustry) {
        handleSelectIndustry(currentIndustry.id);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUsernameTouched(true);

    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameError(validation.error);
      return;
    }

    if (!selectedIndustry || !isValidIndustryId(selectedIndustry)) {
      setIndustryError('entry.industryRequired');
      return;
    }

    setUsernameError('');
    setIndustryError('');
    setUsername(validation.value);

    await onEnterFactory({
      username: validation.value,
      industryId: selectedIndustry,
    });
  };

  const hasSelectedInList = industries.some(
    (ind) => ind.id === selectedIndustry
  );

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 px-4 py-6 text-zinc-900 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl justify-end">
        <LanguageToggle />
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 items-center py-8">
        <div className="w-full space-y-8 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:space-y-0">
          {/* Left Brand Panel */}
          <header className="lg:col-span-5">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
              {t('entry.subtitle')}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
              {t('entry.heading')}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">
              {t('entry.description')}
            </p>

            <ul className="mt-6 space-y-2.5 border-t border-zinc-200 pt-5 text-xs text-zinc-600">
              <li className="flex items-center gap-2.5">
                <Layers
                  strokeWidth={1.75}
                  className="h-4 w-4 shrink-0 text-zinc-500"
                  aria-hidden="true"
                />
                <span>{t('entry.highlights.mrp')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck
                  strokeWidth={1.75}
                  className="h-4 w-4 shrink-0 text-zinc-500"
                  aria-hidden="true"
                />
                <span>{t('entry.highlights.qmpm')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <FileSpreadsheet
                  strokeWidth={1.75}
                  className="h-4 w-4 shrink-0 text-zinc-500"
                  aria-hidden="true"
                />
                <span>{t('entry.highlights.excel')}</span>
              </li>
            </ul>
          </header>

          {/* Right Entry Form Card */}
          <main className="rounded-lg border border-zinc-200 bg-white p-6 sm:p-8 lg:col-span-7">
            <form onSubmit={handleSubmit} noValidate className="space-y-6">
              {/* 1. Username Input */}
              <div>
                <label
                  htmlFor="factory-username"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-700"
                >
                  {t('entry.usernameLabel')}
                </label>
                <input
                  id="factory-username"
                  name="username"
                  type="text"
                  required
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={handleUsernameChange}
                  onBlur={handleUsernameBlur}
                  disabled={isEntering}
                  placeholder={t('entry.usernamePlaceholder')}
                  aria-required="true"
                  aria-invalid={Boolean(usernameError)}
                  aria-describedby={
                    usernameError ? 'username-error' : undefined
                  }
                  className={`h-10 w-full rounded-md border bg-white px-3 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition-colors disabled:bg-zinc-50 disabled:text-zinc-500 ${
                    usernameError
                      ? 'border-red-500 focus:border-red-600 focus:ring-1 focus:ring-red-600'
                      : 'border-zinc-200 focus:border-zinc-900 focus:ring-1 focus:ring-zinc-900'
                  }`}
                />
                {usernameError && (
                  <p
                    id="username-error"
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-red-600"
                  >
                    {t(usernameError)}
                  </p>
                )}
              </div>

              {/* 2. Industry Selection Cards */}
              <fieldset disabled={isEntering}>
                <legend
                  id="industry-group-label"
                  className="mb-2.5 block text-xs font-medium uppercase tracking-wider text-zinc-700"
                >
                  {t('entry.selectIndustryLabel')}
                </legend>

                <div
                  role="radiogroup"
                  aria-labelledby="industry-group-label"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2"
                >
                  {industries.map((industry, index) => {
                    const isSelected = selectedIndustry === industry.id;
                    const isTabbable =
                      isSelected || (!hasSelectedInList && index === 0);

                    return (
                      <button
                        key={industry.id}
                        ref={(el) => {
                          cardRefs.current[index] = el;
                        }}
                        type="button"
                        role="radio"
                        data-industry-id={industry.id}
                        aria-checked={isSelected}
                        tabIndex={isTabbable ? 0 : -1}
                        onClick={() => handleSelectIndustry(industry.id)}
                        onKeyDown={(e) => handleIndustryKeyDown(e, index)}
                        className={`group flex flex-col rounded-lg border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 ${
                          isSelected
                            ? 'border-zinc-900 bg-white ring-1 ring-zinc-900'
                            : 'border-zinc-200 bg-white hover:border-zinc-400'
                        }`}
                      >
                        <IndustryVisual
                          type={industry.visualType}
                          selected={isSelected}
                        />

                        <div className="mt-3.5 flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold tracking-tight text-zinc-950">
                            {t(industry.nameKey)}
                          </span>
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-zinc-900 bg-zinc-900 text-white'
                                : 'border-zinc-300 bg-white text-transparent'
                            }`}
                            aria-hidden="true"
                          >
                            <Check strokeWidth={2.25} className="h-3 w-3" />
                          </span>
                        </div>

                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">
                          {t(industry.descriptionKey)}
                        </p>

                        {industry.specKeys && industry.specKeys.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2.5">
                            {industry.specKeys.map((specKey) => (
                              <span
                                key={specKey}
                                className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600"
                              >
                                {t(specKey)}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {industryError && (
                  <p
                    role="alert"
                    className="mt-2 text-xs font-medium text-red-600"
                  >
                    {t(industryError)}
                  </p>
                )}
              </fieldset>

              {/* 3. Enter Factory Button */}
              <div className="pt-1">
                <button
                  type="submit"
                  disabled={isEntering}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-zinc-900 px-4 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isEntering ? (
                    <>
                      <span
                        className="h-4 w-4 animate-spin rounded-full border-2 border-zinc-600 border-t-white"
                        aria-hidden="true"
                      />
                      <span>{t('entry.entering')}</span>
                    </>
                  ) : (
                    <>
                      <span>{t('entry.enterFactory')}</span>
                      <ArrowRight strokeWidth={1.75} className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </main>
        </div>
      </div>
    </div>
  );
}
