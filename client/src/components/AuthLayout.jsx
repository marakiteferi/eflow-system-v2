import Icon from './Icon';
import { LogoMark } from './ui';

// Hand-drawn strokes for the sample signatures
const SIGNATURES = [
  'M2 17c4-9 8-14 10-12s-5 13-3 14 6-9 8-9-1 7 1 7 5-6 7-6 0 5 2 5 6-3 12-5',
  'M2 13c5-8 9-10 9-6s-6 11-4 11 8-12 11-12-3 10 0 10 5-7 7-7 1 6 4 5 7-6 14-6',
  'M3 18C6 8 9 2 11 4s-4 14-1 14 5-10 8-10 0 8 3 8 4-5 7-5 1 4 4 4 5-1 9-3',
];

const STEPS = [
  { office: 'Library', note: 'No books outstanding', sign: 0 },
  { office: 'Finance Office', note: 'Fees settled', sign: 1 },
  { office: 'Dean of Students', note: 'Cleared', sign: 2 },
  { office: "Registrar's Office", note: 'Waiting for signature' },
];

/** What the product does, as one picture: a form collecting its signatures. */
const SampleDocument = () => (
  <div className="paper relative w-full max-w-[420px] rounded-lg text-[#11181b] shadow-dialog px-8 pt-8 pb-7" aria-hidden="true">
    <p className="text-[13px] text-[#616c71]">Request no. 1042</p>
    <p className="text-[22px] font-semibold tracking-[-0.01em] mt-0.5">Graduation clearance</p>
    <div className="mt-5 space-y-2">
      <div className="h-1.5 rounded-full bg-[#e9eded] w-full" />
      <div className="h-1.5 rounded-full bg-[#e9eded] w-11/12" />
      <div className="h-1.5 rounded-full bg-[#e9eded] w-3/5" />
    </div>
    <ul className="mt-6 border-t border-[#e3e7e8]">
      {STEPS.map((s) => (
        <li key={s.office} className="flex items-center gap-3 h-[60px] border-b border-[#e3e7e8]">
          <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${s.sign === undefined ? 'border-[1.5px] border-dashed border-[#a9b4b8]' : 'bg-[#0d4c5c] text-white'}`}>
            {s.sign !== undefined && <Icon name="check" className="w-3 h-3" strokeWidth={3} />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium leading-5">{s.office}</span>
            <span className="block text-[13px] text-[#616c71] leading-5">{s.note}</span>
          </span>
          {s.sign !== undefined && (
            <svg viewBox="0 0 48 22" className="w-[84px] h-[38px] shrink-0"><path d={SIGNATURES[s.sign]} fill="none" stroke="#1c3f8f" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          )}
        </li>
      ))}
    </ul>
  </div>
);

/** Sign-in, forgotten password and reset password share this frame. */
const AuthLayout = ({ title, subtitle, children }) => (
  <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
    <div className="min-h-screen lg:min-h-0 flex flex-col px-6 sm:px-12 py-8">
      <span className="flex items-center gap-2.5 text-base font-semibold text-gray-900"><LogoMark className="w-8 h-8" /> E-Flow</span>
      <div className="flex-1 flex items-center justify-center py-12">
        <div className="w-full max-w-[360px]">
          <h1 className="text-[30px] leading-9 font-semibold tracking-[-0.02em] text-gray-900">{title}</h1>
          {subtitle && <p className="text-[15px] leading-6 text-gray-500 mt-2">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </div>
      <p className="text-[13px] text-gray-500">© {new Date().getFullYear()} E-Flow</p>
    </div>

    <div className="hidden lg:flex flex-col items-center justify-center gap-12 bg-[#0d4c5c] px-12 py-16 overflow-hidden">
      <SampleDocument />
      <div className="max-w-[420px] w-full text-white">
        <p className="text-[22px] leading-8 font-medium tracking-[-0.01em] text-balance">Every signature, in order, and open to verification.</p>
        <p className="text-[15px] leading-6 text-[#b5d5dd] mt-2 text-pretty">Requests move from office to office on their own. Each approval is signed with a one-time code and linked to the one before it.</p>
      </div>
    </div>
  </div>
);

export default AuthLayout;
