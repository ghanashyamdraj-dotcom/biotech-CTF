import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  IdCard,
  Loader2,
  User,
  Users,
} from 'lucide-react';
import {
  USN_CONFIG,
  getRegistrationStatus,
  submitRegistration,
} from '../services/registrationService.js';

const PARTICIPANT_COUNT = 4;

const createEmptyMembers = () =>
  Array.from({ length: PARTICIPANT_COUNT }, () => ({
    name: '',
    usn: '',
  }));

function validateForm(teamName, members) {
  const errors = {
    teamName: '',
    members: Array.from({ length: PARTICIPANT_COUNT }, () => ({ name: '', usn: '' })),
  };

  let isValid = true;

  if (!teamName.trim()) {
    errors.teamName = 'Team name is required.';
    isValid = false;
  }

  const seenUsns = new Map();

  members.forEach((member, index) => {
    const trimmedName = member.name.trim();
    const normalizedUsn = member.usn.trim().toUpperCase();

    if (!trimmedName) {
      errors.members[index].name = 'Full name is required.';
      isValid = false;
    }

    if (!normalizedUsn) {
      errors.members[index].usn = 'USN is required.';
      isValid = false;
    } else if (!USN_CONFIG.pattern.test(normalizedUsn)) {
      errors.members[index].usn = USN_CONFIG.message;
      isValid = false;
    } else if (seenUsns.has(normalizedUsn)) {
      const firstIndex = seenUsns.get(normalizedUsn);
      errors.members[firstIndex].usn = 'Duplicate USN detected within this team.';
      errors.members[index].usn = 'Duplicate USN detected within this team.';
      isValid = false;
    } else {
      seenUsns.set(normalizedUsn, index);
    }
  });

  return { isValid, errors };
}

export default function RegistrationForm() {
  const registrationStatus = getRegistrationStatus();
  const [teamName, setTeamName] = useState('');
  const [members, setMembers] = useState(createEmptyMembers);
  const [fieldErrors, setFieldErrors] = useState({
    teamName: '',
    members: Array.from({ length: PARTICIPANT_COUNT }, () => ({ name: '', usn: '' })),
  });
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [feedback, setFeedback] = useState(null); // { kind: 'success' | 'error' | 'unavailable', message: string }
  const submitLockRef = useRef(false);

  const isSubmitting = status === 'submitting';
  const isDisabled = isSubmitting || !registrationStatus.isOpen;

  const handleTeamNameChange = (value) => {
    setTeamName(value);
    if (fieldErrors.teamName) {
      setFieldErrors((prev) => ({ ...prev, teamName: '' }));
    }
    if (feedback && status !== 'success') {
      setFeedback(null);
      setStatus('idle');
    }
  };

  const handleMemberChange = (index, field, value) => {
    setMembers((prev) =>
      prev.map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)),
    );

    setFieldErrors((prev) => {
      const nextMembers = prev.members.map((err, i) => {
        if (i === index) {
          return { ...err, [field]: '' };
        }
        if (field === 'usn' && err.usn.includes('Duplicate')) {
          return { ...err, usn: '' };
        }
        return err;
      });
      return { ...prev, members: nextMembers };
    });

    if (feedback && status !== 'success') {
      setFeedback(null);
      setStatus('idle');
    }
  };

  const handleResetForm = () => {
    setTeamName('');
    setMembers(createEmptyMembers());
    setFieldErrors({
      teamName: '',
      members: Array.from({ length: PARTICIPANT_COUNT }, () => ({ name: '', usn: '' })),
    });
    setFeedback(null);
    setStatus('idle');
    submitLockRef.current = false;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!registrationStatus.isOpen || submitLockRef.current || isSubmitting) return;

    const { isValid, errors } = validateForm(teamName, members);
    setFieldErrors(errors);

    if (!isValid) {
      setFeedback({
        kind: 'error',
        message: 'Please resolve the highlighted fields before submitting.',
      });
      setStatus('error');
      return;
    }

    const payload = {
      teamName: teamName.trim(),
      members: members.map((member) => ({
        name: member.name.trim(),
        usn: member.usn.trim().toUpperCase(),
      })),
    };

    submitLockRef.current = true;
    setStatus('submitting');
    setFeedback(null);

    try {
      const result = await submitRegistration(payload);

      if (result.ok) {
        setStatus('success');
        setFeedback({
          kind: 'success',
          message: result.message,
        });
      } else {
        setStatus('error');
        setFeedback({
          kind: result.status === 'unavailable' ? 'unavailable' : 'error',
          message: result.message,
        });
      }
    } catch {
      setStatus('error');
      setFeedback({
        kind: 'error',
        message: 'An unexpected error occurred while submitting your registration.',
      });
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <section
      id="register"
      aria-labelledby="registration-heading"
      className="registration-frame mx-auto w-full max-w-[680px]"
    >
      <div className="registration-panel px-6 py-6 sm:px-9 sm:py-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(54,230,181,0.16)] pb-4">
          <div className="flex items-center gap-2.5">
            <Users size={18} className="shrink-0 text-[#36E6B5]" aria-hidden="true" />
            <h2
              id="registration-heading"
              className="text-base font-semibold tracking-[0.14em] text-[#E5F4F0] sm:text-[17px]"
            >
              TEAM REGISTRATION
            </h2>
          </div>
          <span
            className={`font-mono-tech text-[11px] font-medium tracking-[0.16em] ${
              registrationStatus.isOpen ? 'text-[#36E6B5]' : 'text-[#F28B82]'
            }`}
          >
            {registrationStatus.label}
          </span>
        </div>

        {status === 'success' && feedback ? (
          <div role="status" aria-live="polite" className="py-9 text-center">
            <CheckCircle2
              size={32}
              className="mx-auto mb-3 text-[#36E6B5]"
              aria-hidden="true"
            />
            <h3 className="text-lg font-semibold tracking-[0.04em] text-[#E5F4F0]">
              Registration Submitted
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#91AAA3]">
              {feedback.message}
            </p>
            <div className="mt-6 border-t border-[rgba(54,230,181,0.14)] pt-5">
              <button
                type="button"
                onClick={handleResetForm}
                className="font-mono-tech inline-flex min-h-[40px] items-center justify-center rounded border border-[rgba(54,230,181,0.34)] px-5 py-2 text-xs font-medium tracking-[0.14em] text-[#E5F4F0] transition-colors hover:border-[#36E6B5] hover:text-[#36E6B5]"
              >
                REGISTER ANOTHER TEAM
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
            {!registrationStatus.isOpen && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded border border-[rgba(242,139,130,0.4)] bg-[#261212]/70 px-3.5 py-2.5 text-xs text-[#F5B4AE]"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0 text-[#F28B82]" aria-hidden="true" />
                <span>Registration is currently closed. Submissions are disabled.</span>
              </div>
            )}

            {/* Team Name */}
            <div>
              <label
                htmlFor="team-name"
                className="font-mono-tech mb-1.5 block text-[11px] font-medium tracking-[0.16em] text-[#E5F4F0]"
              >
                TEAM NAME <span className="text-[#36E6B5]" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <Users
                  size={15}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#68827B]"
                  aria-hidden="true"
                />
                <input
                  id="team-name"
                  name="teamName"
                  type="text"
                  autoComplete="organization"
                  placeholder="Enter your team name..."
                  value={teamName}
                  onChange={(e) => handleTeamNameChange(e.target.value)}
                  disabled={isDisabled}
                  required
                  aria-invalid={Boolean(fieldErrors.teamName)}
                  aria-describedby={fieldErrors.teamName ? 'team-name-error' : undefined}
                  className="bio-input min-h-[44px] w-full rounded py-2.5 pr-3.5 pl-10 text-sm"
                />
              </div>
              {fieldErrors.teamName && (
                <p id="team-name-error" role="alert" className="mt-1.5 text-xs text-[#F28B82]">
                  {fieldErrors.teamName}
                </p>
              )}
            </div>

            {/* Four Participant Entries: 2-column desktop, 1-column mobile */}
            <div className="border-t border-[rgba(54,230,181,0.14)] pt-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <p className="font-mono-tech text-[11px] font-medium tracking-[0.16em] text-[#E5F4F0]">
                  TEAM MEMBERS
                </p>
                <span className="font-mono-tech text-[11px] tracking-[0.1em] text-[#36E6B5]">
                  4 REQUIRED
                </span>
              </div>

              <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                {members.map((member, index) => {
                  const numLabel = `0${index + 1}`;
                  const isLeader = index === 0;
                  const nameId = `member-${numLabel}-name`;
                  const usnId = `member-${numLabel}-usn`;
                  const nameErr = fieldErrors.members[index].name;
                  const usnErr = fieldErrors.members[index].usn;

                  return (
                    <fieldset
                      key={numLabel}
                      disabled={isDisabled}
                      className="space-y-2.5 rounded border border-[rgba(54,230,181,0.14)] bg-[#02100E]/68 p-3.5"
                    >
                      <legend className="font-mono-tech flex items-center gap-2 px-1 text-[11px] font-medium tracking-[0.13em] text-[#E5F4F0]">
                        <span>PARTICIPANT {numLabel}</span>
                        {isLeader && (
                          <>
                            <span aria-hidden="true" className="text-[#13A98A]">·</span>
                            <span className="text-[#36E6B5]">TEAM LEADER</span>
                          </>
                        )}
                      </legend>

                      <div>
                        <label htmlFor={nameId} className="sr-only">
                          Participant {numLabel} Full Name
                        </label>
                        <div className="relative">
                          <User
                            size={14}
                            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#68827B]"
                            aria-hidden="true"
                          />
                          <input
                            id={nameId}
                            name={`members[${index}].name`}
                            type="text"
                            autoComplete={isLeader ? 'name' : 'off'}
                            placeholder={`${index + 1}. Full Name`}
                            value={member.name}
                            onChange={(e) => handleMemberChange(index, 'name', e.target.value)}
                            required
                            aria-invalid={Boolean(nameErr)}
                            aria-describedby={nameErr ? `${nameId}-error` : undefined}
                            className="bio-input min-h-[40px] w-full rounded py-2 pr-3 pl-9 text-sm"
                          />
                        </div>
                        {nameErr && (
                          <p id={`${nameId}-error`} role="alert" className="mt-1 text-xs text-[#F28B82]">
                            {nameErr}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor={usnId} className="sr-only">
                          Participant {numLabel} USN
                        </label>
                        <div className="relative">
                          <IdCard
                            size={14}
                            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#68827B]"
                            aria-hidden="true"
                          />
                          <input
                            id={usnId}
                            name={`members[${index}].usn`}
                            type="text"
                            autoComplete="off"
                            autoCapitalize="characters"
                            placeholder="USN"
                            value={member.usn}
                            onChange={(e) => handleMemberChange(index, 'usn', e.target.value)}
                            required
                            aria-invalid={Boolean(usnErr)}
                            aria-describedby={usnErr ? `${usnId}-error` : undefined}
                            className="bio-input font-mono-tech min-h-[40px] w-full rounded py-2 pr-3 pl-9 text-xs tracking-[0.08em] uppercase"
                          />
                        </div>
                        {usnErr && (
                          <p id={`${usnId}-error`} role="alert" className="mt-1 text-xs text-[#F28B82]">
                            {usnErr}
                          </p>
                        )}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </div>

            {feedback && status === 'error' && (
              <div
                role="alert"
                aria-live="assertive"
                className="flex items-start gap-2.5 rounded border border-[rgba(242,139,130,0.45)] bg-[#261212]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[#F5B4AE]"
              >
                <AlertCircle
                  size={15}
                  className="mt-0.5 shrink-0 text-[#F28B82]"
                  aria-hidden="true"
                />
                <div>
                  {feedback.kind === 'unavailable' && (
                    <span className="font-mono-tech mr-1.5 font-semibold tracking-[0.08em] text-[#F28B82]">
                      SERVICE UNAVAILABLE:
                    </span>
                  )}
                  <span>{feedback.message}</span>
                </div>
              </div>
            )}

            <div className="pt-1">
              <button
                type="submit"
                disabled={isDisabled}
                className="bio-submit-btn font-mono-tech flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3 text-xs font-semibold tracking-[0.2em]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                    <span>SUBMITTING REGISTRATION...</span>
                  </>
                ) : (
                  <>
                    <span>REGISTER TEAM</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
