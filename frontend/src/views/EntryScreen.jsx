import React, { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  DEFAULT_INDUSTRY_ID,
  INDUSTRIES,
  isValidIndustryId,
} from '../config/industries';
import { validateUsername } from '../utils/session';
import IndustryVisual from '../components/IndustryVisual';

export default function EntryScreen({
  initialUsername = '',
  initialIndustry = DEFAULT_INDUSTRY_ID,
  industries = INDUSTRIES,
  isEntering = false,
  onEnterFactory,
}) {
  const [username, setUsername] = useState(initialUsername);
  const [selectedIndustry, setSelectedIndustry] = useState(
    isValidIndustryId(initialIndustry) ? initialIndustry : DEFAULT_INDUSTRY_ID
  );
  const [usernameError, setUsernameError] = useState('');
  const [industryError, setIndustryError] = useState('');

  const handleUsernameChange = (e) => {
    setUsername(e.target.value);
    if (usernameError) {
      setUsernameError('');
    }
  };

  const handleSelectIndustry = (industryId) => {
    setSelectedIndustry(industryId);
    if (industryError) {
      setIndustryError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameError(validation.error);
      return;
    }

    if (!selectedIndustry || !isValidIndustryId(selectedIndustry)) {
      setIndustryError('Please select an industry.');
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

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-10 text-zinc-900">
      <div className="w-full max-w-2xl">
        {/* Industrial ERP Title Header */}
        <header className="mb-8 text-center">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
            INDUSTRIAL ENGINEERING EXPERIENCE
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950 sm:text-3xl">
            FACTORY SIMULATOR
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            Choose your factory. Start managing production.
          </p>
        </header>

        {/* Main Entry Card */}
        <main className="rounded-lg border border-zinc-200 bg-white p-6 sm:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {/* 1. Username Input */}
            <div>
              <label
                htmlFor="factory-username"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-700"
              >
                Username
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
                disabled={isEntering}
                placeholder="Enter your username"
                aria-required="true"
                aria-invalid={Boolean(usernameError)}
                aria-describedby={usernameError ? 'username-error' : undefined}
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
                  {usernameError}
                </p>
              )}
            </div>

            {/* 2. Industry Selection Cards */}
            <fieldset disabled={isEntering}>
              <legend className="mb-2.5 block text-xs font-medium uppercase tracking-wider text-zinc-700">
                Select Industry
              </legend>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {industries.map((industry) => {
                  const isSelected = selectedIndustry === industry.id;
                  return (
                    <button
                      key={industry.id}
                      type="button"
                      data-industry-id={industry.id}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectIndustry(industry.id)}
                      className={`group flex flex-col rounded-lg border p-4 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${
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
                          {industry.name}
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
                        {industry.shortDescription}
                      </p>

                      {industry.specs && industry.specs.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-100 pt-2.5">
                          {industry.specs.map((spec) => (
                            <span
                              key={spec}
                              className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-600"
                            >
                              {spec}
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
                  {industryError}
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
                    <span>Entering Factory...</span>
                  </>
                ) : (
                  <>
                    <span>Enter Factory</span>
                    <ArrowRight strokeWidth={1.75} className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
