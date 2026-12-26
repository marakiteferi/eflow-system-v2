import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';

/** Building blocks shared by every page, so the whole app looks and behaves the same. */

/** The E-Flow mark: an E drawn as a route, with a step at its end. */
export const LogoMark = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
    <rect width="32" height="32" rx="7.5" className="fill-accent" />
    <path d="M22 9h-7.5a4 4 0 00-4 4v6a4 4 0 004 4H22M10.5 16H20" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="20.6" cy="16" r="2.5" fill="#fff" />
  </svg>
);

export const Logo = ({ subtitle, className = '' }) => (
  <span className={`flex items-center gap-2.5 ${className}`}>
    <LogoMark />
    <span className="min-w-0">
      <span className="block text-[15px] font-semibold leading-tight">E-Flow</span>
      {subtitle && <span className="block text-xs text-gray-500 leading-tight truncate">{subtitle}</span>}
    </span>
  </span>
);

export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-8">
    <div className="min-w-0">
      <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.015em] text-gray-900">{title}</h1>
      {subtitle && <p className="text-gray-500 mt-1.5 text-[15px] leading-6 max-w-2xl text-pretty">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2 shrink-0">{actions}</div>}
  </div>
);

export const Card = ({ className = '', children }) => (
  <div className={`bg-surface border border-line rounded-xl ${className}`}>{children}</div>
);

export const CardHeader = ({ title, subtitle, actions }) => (
  <div className="px-5 py-4 flex items-center justify-between gap-4 border-b border-line">
    <div className="min-w-0">
      <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
      {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
    </div>
    {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

/** Key numbers side by side in one panel. items: [{ label, value, hint, alert }] */
const STAT_COLUMNS = { 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' };
export const StatStrip = ({ items, label }) => (
  <dl aria-label={label} className={`grid grid-cols-2 ${STAT_COLUMNS[items.length] || 'lg:grid-cols-4'} gap-px overflow-hidden bg-line border border-line rounded-xl`}>
    {items.map((s) => (
      <div key={s.label} className="bg-surface px-5 py-4 last:odd:col-span-2 lg:last:odd:col-span-1">
        <dt className="text-[13px] text-gray-500 flex items-center gap-1.5">
          {s.alert && <span className="w-1.5 h-1.5 rounded-full bg-red-500" aria-hidden="true" />}
          {s.label}
        </dt>
        <dd className={`mt-1.5 text-[28px] leading-8 font-semibold tracking-tight tabular-nums ${s.alert ? 'text-red-700' : 'text-gray-900'}`}>{s.value}</dd>
        {s.hint && <dd className="text-xs text-gray-500 mt-1">{s.hint}</dd>}
      </div>
    ))}
  </dl>
);

// Rendered at the end of <body>, so no page layout can clip or shift it
export const Modal = (props) => createPortal(<ModalBox {...props} />, document.body);

const MODAL_WIDTH = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-3xl' };

const ModalBox = ({ title, subtitle, onClose, children, footer, wide = false, size }) => (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-[80]" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
    <div role="dialog" aria-modal="true" aria-label={title}
      className={`page-in bg-surface text-gray-900 border border-line rounded-2xl shadow-dialog w-full ${MODAL_WIDTH[size || (wide ? 'xl' : 'md')]} max-h-[90vh] flex flex-col`}>
      <div className="px-6 pt-5 pb-1 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
          {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
        </div>
        {onClose && <IconButton icon="close" label="Close" onClick={onClose} className="-mr-2 -mt-1" />}
      </div>
      <div className="px-6 py-4 overflow-y-auto">{children}</div>
      {footer && <div className="px-6 pt-3 pb-5 flex flex-wrap justify-end gap-2">{footer}</div>}
    </div>
  </div>
);

const TONES = {
  gray: 'bg-gray-100 text-gray-700',
  brand: 'bg-brand-50 text-brand-700',
  green: 'bg-green-50 text-green-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
};

export const Badge = ({ tone = 'gray', children, title }) => (
  <span title={title} className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-md whitespace-nowrap ${TONES[tone] || TONES.gray}`}>{children}</span>
);

const STATUS = {
  Pending: { label: 'In review', dot: 'bg-amber-500' },
  Approved: { label: 'Approved', dot: 'bg-green-500' },
  Rejected: { label: 'Rejected', dot: 'bg-red-500' },
};

/** Where a document stands, in the same words and colours everywhere */
export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || { label: status || 'Unknown', dot: 'bg-gray-400' };
  return (
    <span className="inline-flex items-center gap-2 text-sm text-gray-700 whitespace-nowrap">
      <span className={`w-2 h-2 rounded-full ${s.dot}`} aria-hidden="true" />{s.label}
    </span>
  );
};

const VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hover',
  secondary: 'bg-surface text-gray-800 border border-gray-300 hover:bg-gray-50 hover:border-gray-400',
  danger: 'bg-danger text-white hover:bg-danger-hover',
  ghost: 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
};
const SIZES = { md: 'h-10 px-4 text-sm', sm: 'h-8 px-3 text-[13px]' };

export const Button = ({ variant = 'primary', size = 'md', icon, className = '', children, ...props }) => (
  <button {...props}
    className={`inline-flex items-center justify-center gap-2 font-medium rounded-lg whitespace-nowrap transition-colors disabled:opacity-45 disabled:pointer-events-none ${SIZES[size]} ${VARIANTS[variant]} ${className}`}>
    {icon && <Icon name={icon} className="w-4 h-4 -ml-0.5" strokeWidth={1.8} />}{children}
  </button>
);

export const IconButton = ({ icon, label, className = '', children, ...props }) => (
  <button type="button" aria-label={label} title={label} {...props}
    className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors ${className}`}>
    <Icon name={icon} />{children}
  </button>
);

/** A small text action, as in table rows */
export const TextButton = ({ tone = 'brand', className = '', ...props }) => {
  const tones = { brand: 'text-brand-600 hover:text-brand-800', gray: 'text-gray-500 hover:text-gray-900', red: 'text-red-600 hover:text-red-800' };
  return <button type="button" {...props} className={`text-[13px] font-medium whitespace-nowrap transition-colors ${tones[tone]} ${className}`} />;
};

export const Field = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-sm font-medium text-gray-800 mb-1.5">{label}</span>
    {children}
    {hint && <span className="block text-[13px] text-gray-500 mt-1.5">{hint}</span>}
  </label>
);

export const inputClass = 'field';

/** Choose a file by clicking or dropping it */
export const FilePicker = ({ file, onChange, accept, hint, id }) => {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0]) onChange(e.dataTransfer.files[0]); }}
      className={`flex items-center gap-3 px-4 py-3.5 border rounded-lg cursor-pointer transition-colors focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100 ${over ? 'border-brand-500 bg-brand-50' : file ? 'border-gray-300 bg-surface' : 'border-dashed border-gray-300 bg-gray-50 hover:border-gray-400'}`}>
      <Icon name={file ? 'document' : 'upload'} className="w-5 h-5 text-gray-500" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-gray-900 truncate">{file ? file.name : 'Choose a file or drop it here'}</span>
        <span className="block text-[13px] text-gray-500">{file ? `${Math.max(1, Math.round(file.size / 1024))} KB` : hint}</span>
      </span>
      {file && <span className="text-[13px] font-medium text-brand-600">Change</span>}
      <input id={id} type="file" accept={accept} className="sr-only" onChange={(e) => { if (e.target.files[0]) onChange(e.target.files[0]); }} />
    </label>
  );
};

/** One choice out of a few, such as a status filter. options: [[key, label]] */
export const Segmented = ({ options, value, onChange, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex p-0.5 bg-gray-100 rounded-lg max-w-full overflow-x-auto">
    {options.map(([key, text]) => (
      <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
        className={`h-8 px-3 text-[13px] font-medium rounded-md whitespace-nowrap transition-colors ${value === key ? 'bg-surface text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}>
        {text}
      </button>
    ))}
  </div>
);

const NOTICE = {
  error: ['bg-red-50 text-red-800', 'warning'],
  success: ['bg-green-50 text-green-800', 'check'],
  warning: ['bg-amber-50 text-amber-800', 'warning'],
  info: ['bg-gray-50 text-gray-700', 'document'],
};

/** A short message inside a page or dialog */
export const Notice = ({ type = 'info', children, className = '' }) => (
  <div role={type === 'error' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-lg px-3.5 py-3 text-sm leading-5 ${NOTICE[type][0]} ${className}`}>
    <Icon name={NOTICE[type][1]} className="w-[18px] h-[18px] mt-px" />
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);

/** The result of an action, shown briefly at the bottom of the screen */
export const Toast = ({ type, text }) => (text ? createPortal(
  <div role="status" className="page-in fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] w-max max-w-[calc(100vw-32px)]">
    <div className="flex items-center gap-2.5 pl-3.5 pr-4 py-3 bg-surface text-gray-900 border border-line rounded-xl shadow-pop text-sm font-medium">
      <Icon name={type === 'error' ? 'warning' : 'check'} className={`w-[18px] h-[18px] ${type === 'error' ? 'text-red-600' : 'text-green-600'}`} strokeWidth={2} />
      {text}
    </div>
  </div>, document.body) : null);

export const EmptyState = ({ title, children, action }) => (
  <div className="px-6 py-14 text-center border border-dashed border-gray-300 rounded-xl">
    {title && <p className="font-medium text-gray-900">{title}</p>}
    <div className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">{children}</div>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const Loading = ({ children = 'Loading…' }) => <div className="py-14 text-center text-sm text-gray-500">{children}</div>;

/** The services someone can request. items: [{ id, name, description, lockMessage, onSelect }] */
export const ServiceGrid = ({ items }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
    {items.map((s) => (
      <button key={s.id} type="button" onClick={s.onSelect} disabled={!!s.lockMessage}
        className={`group flex flex-col text-left p-5 border rounded-xl transition-[border-color,box-shadow] ${s.lockMessage ? 'border-line bg-gray-50 cursor-not-allowed' : 'border-line bg-surface hover:border-gray-400 hover:shadow-pop'}`}>
        <span className="flex items-start justify-between gap-3 w-full">
          <span className={`text-base font-semibold ${s.lockMessage ? 'text-gray-500' : 'text-gray-900'}`}>{s.name}</span>
          <Icon name={s.lockMessage ? 'lock' : 'chevronRight'} className="w-[18px] h-[18px] mt-0.5 text-gray-400 group-enabled:group-hover:text-brand-600 transition-colors" />
        </span>
        <span className="text-sm leading-6 text-gray-500 mt-1.5 text-pretty">{s.description}</span>
        {s.lockMessage && <span className="text-[13px] text-amber-700 mt-3">{s.lockMessage}</span>}
      </button>
    ))}
  </div>
);

/** Search hits: the words around the match in the document's own text */
export const Excerpt = ({ text, query }) => {
  const at = text?.toLowerCase().indexOf(query.toLowerCase()) ?? -1;
  if (at < 0) return null;
  return <p className="text-[13px] text-gray-500 mt-1 line-clamp-2">…{text.substring(Math.max(0, at - 30), at + 60)}…</p>;
};

export const initials = (name) => (name || '?').replace(/\(.*?\)/g, '').split(' ').filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

export const Avatar = ({ name, size = 'md' }) => (
  <div aria-hidden="true" className={`${size === 'sm' ? 'w-8 h-8 text-xs' : 'w-9 h-9 text-[13px]'} rounded-full bg-brand-100 text-brand-700 font-semibold flex items-center justify-center flex-shrink-0`}>
    {initials(name)}
  </div>
);
