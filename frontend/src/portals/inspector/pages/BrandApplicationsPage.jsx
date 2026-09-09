import React, { useState, useEffect } from 'react';
import {
  Building2,
  FileCheck,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  Package,
  Clock,
  Sparkles,
  Scale,
  ShieldAlert,
  AlertOctagon,
  Info,
  MapPin,
  Calendar,
  Camera,
  Maximize2,
  ExternalLink,
  Loader2,
  Send,
  RotateCcw,
} from 'lucide-react';
import { inspectorAPI, fieldVisitAPI, reportsAPI } from '../../../services/api';
import { getProductImageUrl } from '../../../components/ProductDetailModal';
import toast from 'react-hot-toast';

export default function BrandApplicationsPage() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedApp, setSelectedApp] = useState(null);
  const [inspectorNotes, setInspectorNotes] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [violationsState, setViolationsState] = useState([]);
  const [zoomImageUrl, setZoomImageUrl] = useState(null);

  // Field Visit Recommendation Modal State
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [visitForm, setVisitForm] = useState({
    scheduled_date: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
    scheduled_time: '11:30 AM',
    visit_location_name: '',
    visit_location_type: 'MANUFACTURING_PLANT',
    visit_address: '',
    visit_trigger_reason: '',
  });

  // 15-Day Resolution Desk Dispatch Modal State
  const [showDeskModal, setShowDeskModal] = useState(false);
  const [deskForm, setDeskForm] = useState({
    directive_text: '',
    sla_days: 15,
    selected_violation: null,
  });

  // Violations & Required Documents Modal State
  const [showViolationsModal, setShowViolationsModal] = useState(false);
  const [violationsForm, setViolationsForm] = useState({
    directive_text: '',
    required_docs: [
      'Corrected Packaging Artwork & High-Res Die-Line (Front & Back)',
      'NABL / Accredited Laboratory Font Height & Measurement Report',
      'Rule 27 Manufacturer Legal Undertaking / Affidavit',
    ],
    sla_days: 15,
  });

  useEffect(() => {
    fetchQueue();
  }, []);

  const fetchQueue = async () => {
    try {
      setLoading(true);
      const res = await inspectorAPI.getPreMarketQueue();
      setQueue(res.data || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load Brand Owner Applications Queue');
    } finally {
      setLoading(false);
    }
  };

  const isVisitActive = (q) => {
    const s = (q.status || '').toLowerCase();
    return s === 'pending_field_inspection' || s === 'visit_sanctioned' || !!q.visit_order;
  };

  const isViolationsReview = (q) => {
    if (!q) return false;
    const s = (q.status || '').toLowerCase();
    return (
      s === 'under_violations_review' ||
      s === 'violations_review' ||
      s.includes('violations_review') ||
      (q.inspector_notes && q.inspector_notes.toLowerCase().includes('violations review')) ||
      (q.supervisor_notes && q.supervisor_notes.toLowerCase().includes('violations review'))
    );
  };

  const isHistory = (q) => {
    if (isViolationsReview(q)) return false;
    const s = (q.status || '').toLowerCase();
    return s === 'approved_certified' || s === 'rejected_sanctioned';
  };

  const isSubInspectorVerified = (q) => {
    return Boolean(
      q.sub_inspector_verified ||
      q.is_resolved_by_sub_inspector ||
      q.inspector_notes?.includes('APPROVED BY SUB-INSPECTOR') ||
      q.supervisor_notes?.includes('RESOLVED BY SUB-INSPECTOR') ||
      q.supervisor_notes?.includes('VERIFIED & APPROVED BY SUB-INSPECTOR')
    );
  };

  // Dedicated Brand Owner Applications filter:
  // Fresh inbound applications submitted by brand owners / packaging manufacturers awaiting initial review
  const isBrandOwnerApplication = (q) => {
    if (isViolationsReview(q)) return false;
    if (isHistory(q) || isVisitActive(q)) return false;
    if (isSubInspectorVerified(q)) return false;
    const s = (q.status || '').toLowerCase();
    if (s === 'pending_almo_sanction' || s === 'pending_clmo_approval') return false;

    const isNew = s === 'pending_inspector' || s === 'submitted' || s === 'new' || !q.inspector_verified_at;
    const isEscalatedViolation = s.includes('violation_issued') || s.includes('sanctioned');
    return isNew && !isEscalatedViolation;
  };

  const uniqueQueue = Array.from(
    new Map((queue || []).map((item) => [item.id, item])).values()
  );

  const brandAppsQueue = uniqueQueue.filter(isBrandOwnerApplication);

  const filtered = brandAppsQueue.filter((a) => {
    const matchesSearch =
      a.product_name?.toLowerCase().includes(search.toLowerCase()) ||
      a.brand?.toLowerCase().includes(search.toLowerCase()) ||
      a.company_name?.toLowerCase().includes(search.toLowerCase()) ||
      a.certificate_number?.toLowerCase().includes(search.toLowerCase()) ||
      String(a.id).includes(search);

    const matchesCategory =
      categoryFilter === 'ALL' ||
      (a.category || '').toLowerCase() === categoryFilter.toLowerCase();

    return matchesSearch && matchesCategory;
  });

  const handleOpenInspectModal = (app) => {
    setSelectedApp(app);
    setViolationsState(app.violations || []);
    setInspectorNotes(
      `Pre-market optical label verification completed for ${app.product_name} (${app.brand}). Declarations audited under Legal Metrology Rules 2011.`
    );
  };

  const toggleViolationStatus = (index) => {
    setViolationsState((prev) => {
      const updated = [...prev];
      const curr = updated[index].status;
      updated[index] = {
        ...updated[index],
        status: curr === 'DETECTED_BREACH' ? 'VERIFIED_COMPLIANT' : 'DETECTED_BREACH',
      };
      return updated;
    });
  };

  // 1. Digital Pre-Market Fast-Track Approval
  const handleVerifyDigital = async () => {
    if (!selectedApp) return;
    try {
      setVerifying(true);
      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'APPROVE_DIGITAL',
        notes: inspectorNotes,
        violations: violationsState,
        visit_recommended: false,
      });
      toast.success('Pre-market packaging verified & forwarded to CLMO Directorate for Certificate issuance!');
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to complete pre-market verification');
    } finally {
      setVerifying(false);
    }
  };

  // 2. Recommend Field Visit & Forward to ALMO
  const handleOpenVisitModal = () => {
    if (!selectedApp) return;
    setVisitForm({
      scheduled_date: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
      scheduled_time: '11:30 AM',
      visit_location_name: `${selectedApp.company_name || 'Packaging Unit'} Plant #1`,
      visit_location_type: 'MANUFACTURING_PLANT',
      visit_address: 'Plot 42, Industrial Area Phase II, Packaging Corridor',
      visit_trigger_reason: `Schedule II numeral font height discrepancy (< 2.0mm) & Rule 11(2)(c) sticker integrity verification on ${selectedApp.product_name}.`,
    });
    setShowVisitModal(true);
  };

  const handleConfirmRecommendVisit = async () => {
    if (!selectedApp) return;
    try {
      setVerifying(true);
      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'RECOMMEND_VISIT',
        notes: inspectorNotes,
        violations: violationsState,
        visit_recommended: true,
        visit_recommendation_justification: visitForm.visit_trigger_reason,
        visit_schedule: visitForm,
      });
      toast.success('Field Visit Order recommendation sanctioned & queued for ALMO review!');
      setShowVisitModal(false);
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to sanction field visit');
    } finally {
      setVerifying(false);
    }
  };

  // 3. Advise Manufacturer — Digital Correction Loop
  const handleAdviseCorrection = async () => {
    if (!selectedApp) return;
    try {
      setVerifying(true);
      const notes =
        inspectorNotes ||
        'Minor clerical or layout deficiency detected. Brand Owner requested to submit corrected digital artwork proof within statutory window.';
      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'SEND_TO_VIOLATIONS_REVIEW',
        inspector_notes: notes,
        notes: notes,
        violations: violationsState,
        visit_recommended: false,
      });
      toast.success('Notice dispatched & application routed to Violations Review!');
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to dispatch correction notice');
    } finally {
      setVerifying(false);
    }
  };

  // Dedicated Send to Violations Review action
  const handleSendToViolationsReview = async () => {
    if (!selectedApp) return;
    try {
      setVerifying(true);
      const notes =
        inspectorNotes ||
        `Flagged with statutory infractions and routed to Violations Review by Lead Inspector.`;
      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'SEND_TO_VIOLATIONS_REVIEW',
        inspector_notes: notes,
        notes: notes,
        violations: violationsState,
        visit_recommended: false,
      });
      toast.success(`Application #${selectedApp.id} (${selectedApp.product_name}) sent to Violations Review!`);
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to send to Violations Review');
    } finally {
      setVerifying(false);
    }
  };

  // 4. Open 15-Day Resolution Desk Dispatch Modal
  const handleOpenDeskModal = (violation) => {
    setDeskForm({
      directive_text: `Statutory defect notice under Legal Metrology Act 2009: Correct packaging declaration for ${violation?.title || 'discrepancy'}. Submit compliant artwork proofs within 15 days.`,
      sla_days: 15,
      selected_violation: violation,
    });
    setShowDeskModal(true);
  };

  const handleConfirmDeskDispatch = async () => {
    if (!selectedApp) return;
    try {
      setVerifying(true);
      const notesText = `[DISPATCHED TO 15-DAY RESOLUTION DESK] ${deskForm.directive_text}`;
      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'SEND_TO_VIOLATIONS_REVIEW',
        inspector_notes: notesText,
        notes: notesText,
        violations: violationsState,
        visit_recommended: false,
        deficiencies: deskForm.selected_violation ? [deskForm.selected_violation.title] : undefined,
        deficiency_directive: deskForm.directive_text,
      });
      toast.success(`Statutory defect case opened & routed to Violations Review with ${deskForm.sla_days}-Day SLA cure window!`);
      setShowDeskModal(false);
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to dispatch case to Resolution Desk');
    } finally {
      setVerifying(false);
    }
  };

  // 5. Open Violations & Required Documents Modal
  const handleOpenViolationsModal = () => {
    if (!selectedApp) return;
    const detectedBreaches = violationsState.filter((v) => v.status === 'DETECTED_BREACH');
    const defaultDirective = detectedBreaches.length > 0
      ? `Statutory Non-Compliance Notice: ${detectedBreaches.map((b) => b.title || b.rule_code).join(', ')}. Brand owner must submit demanded rectification documents within 15 days.`
      : `Statutory Non-Compliance Notice under Legal Metrology Rules 2011: Submit revised packaging artwork and NABL font height certificate within 15 days.`;

    setViolationsForm({
      directive_text: defaultDirective,
      required_docs: [
        'Corrected Packaging Artwork & High-Res Die-Line (Front & Back)',
        'NABL / Accredited Laboratory Font Height & Measurement Report',
        'Rule 27 Manufacturer Legal Undertaking / Affidavit',
      ],
      sla_days: 15,
    });
    setShowViolationsModal(true);
  };

  const handleToggleDoc = (doc) => {
    setViolationsForm((prev) => {
      const exists = prev.required_docs.includes(doc);
      return {
        ...prev,
        required_docs: exists
          ? prev.required_docs.filter((d) => d !== doc)
          : [...prev.required_docs, doc],
      };
    });
  };

  const handleConfirmViolationsWithDocs = async () => {
    if (!selectedApp) return;
    if (violationsForm.required_docs.length === 0) {
      toast.error('Please select at least one statutory required document.');
      return;
    }
    try {
      setVerifying(true);
      const docsSummary = violationsForm.required_docs.map((d) => `• ${d}`).join('\n');
      const fullNotes = `[STATUTORY DEFECTS IDENTIFIED — REQUIRED DOCUMENTS DEMANDED]\nDirective: ${violationsForm.directive_text}\n\nMandatory Documents Demanded (15-Day Cure Window):\n${docsSummary}`;

      await inspectorAPI.verifyPreMarket(selectedApp.id, {
        decision: 'SEND_TO_VIOLATIONS_REVIEW',
        inspector_notes: fullNotes,
        notes: fullNotes,
        violations: violationsState,
        visit_recommended: false,
        deficiencies: violationsForm.required_docs,
        deficiency_directive: violationsForm.directive_text,
      });

      toast.success('Statutory violations recorded & application sent to Violations Review!');
      setShowViolationsModal(false);
      setSelectedApp(null);
      fetchQueue();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || 'Failed to dispatch violation requirements');
    } finally {
      setVerifying(false);
    }
  };

  const detectedBreaches = violationsState.filter((v) => v.status === 'DETECTED_BREACH');
  const hasCriticalViolation = detectedBreaches.some((v) => v.severity === 'critical');
  const hasMajorViolation = detectedBreaches.some((v) => v.severity === 'major');
  const hasMinorOnly = detectedBreaches.length > 0 && !hasCriticalViolation && !hasMajorViolation;

  return (
    <div className="space-y-6 animate-fade-in text-slate-800">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 border border-indigo-500/30 rounded-3xl p-6 shadow-md text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-cyan-600/80 text-white flex items-center justify-center shadow-lg shadow-cyan-600/30 border border-cyan-400/30 shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  Brand Owner Inbound Applications
                </h1>
                <span className="text-3xs font-mono font-bold bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 px-2 py-0.5 rounded-full">
                  NEW INBOUND DESK
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                Dedicated intake queue for packaging clearance applications submitted by registered FMCG brand owners & manufacturers awaiting initial inspector triage.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchQueue}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Refresh Applications</span>
            </button>
          </div>
        </div>

        {/* Stats Pill Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-6 pt-5 border-t border-indigo-900/60 text-xs">
          <div className="bg-slate-950/40 border border-cyan-500/20 rounded-2xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 text-2xs uppercase block font-bold">Total Inbound Submissions</span>
              <span className="text-lg font-black text-cyan-300">{brandAppsQueue.length} Applications</span>
            </div>
            <Building2 className="w-6 h-6 text-cyan-400/70" />
          </div>

          <div className="bg-slate-950/40 border border-indigo-500/20 rounded-2xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 text-2xs uppercase block font-bold">Food & Beverages</span>
              <span className="text-lg font-black text-amber-300">
                {brandAppsQueue.filter((a) => (a.category || '').toLowerCase() === 'food').length} Applications
              </span>
            </div>
            <Package className="w-6 h-6 text-amber-400/60" />
          </div>

          <div className="bg-slate-950/40 border border-indigo-500/20 rounded-2xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 text-2xs uppercase block font-bold">Awaiting OCR / Triage</span>
              <span className="text-lg font-black text-indigo-300">
                {brandAppsQueue.filter((a) => !a.inspector_verified_at).length} Pending
              </span>
            </div>
            <Clock className="w-6 h-6 text-indigo-400/60" />
          </div>

          <div className="bg-slate-950/40 border border-indigo-500/20 rounded-2xl p-3.5 flex items-center justify-between">
            <div>
              <span className="text-slate-400 text-2xs uppercase block font-bold">Statutory SLA Target</span>
              <span className="text-lg font-black text-emerald-300">72 Hours Fast-Track</span>
            </div>
            <ShieldCheck className="w-6 h-6 text-emerald-400/60" />
          </div>
        </div>
      </div>

      {/* Controls & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-2 overflow-x-auto">
          {['ALL', 'food', 'beverage', 'cosmetics', 'pharmaceutical', 'general'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold capitalize cursor-pointer transition-all ${
                categoryFilter === cat
                  ? 'bg-cyan-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'ALL' ? 'All Categories' : cat}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, brand, or company..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-cyan-600"
          />
        </div>
      </div>

      {/* Submissions Grid */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 bg-white rounded-3xl border border-slate-200">
          <Loader2 className="w-8 h-8 text-cyan-600 animate-spin" />
          <span className="text-xs font-bold text-slate-500">Loading Brand Owner Applications...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white border border-slate-200 rounded-3xl p-8 space-y-2">
          <Building2 className="w-12 h-12 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700">No Inbound Brand Owner Applications</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Applications newly submitted by brand owners or packaging manufacturers from the Brand Owner Portal will appear here for statutory pre-market review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((app, index) => {
            return (
              <div
                key={`brand-app-${app.id}-${index}`}
                onClick={() => handleOpenInspectModal(app)}
                className="bg-white border border-cyan-200/80 hover:border-cyan-400 rounded-3xl p-6 space-y-4 hover:shadow-lg transition-all cursor-pointer relative group flex flex-col justify-between bg-gradient-to-b from-white to-cyan-50/10"
              >
                <div className="space-y-3.5">
                  {/* Status Badges */}
                  <div className="flex items-center justify-between">
                    <span className="text-2xs font-mono font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200">
                      ID #{app.id}
                    </span>

                    <span className="text-2xs font-extrabold uppercase bg-cyan-100 text-cyan-900 border border-cyan-300 px-2.5 py-1 rounded-full flex items-center gap-1">
                      <Building2 className="w-3 h-3 text-cyan-700" />
                      <span>Brand Application</span>
                    </span>
                  </div>

                  {/* Product Title & Thumbnail */}
                  <div className="flex gap-3 items-start">
                    <div className="w-14 h-14 rounded-2xl bg-slate-900 overflow-hidden border border-slate-200 shrink-0 flex items-center justify-center relative shadow-inner">
                      <img
                        src={getProductImageUrl(app) || '/uploads/artwork_sample.png'}
                        alt={app.product_name}
                        onError={(e) => {
                          if (!e.target.src.includes('artwork_sample.png')) {
                            e.target.src = '/uploads/artwork_sample.png';
                          }
                        }}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-black text-base text-slate-900 group-hover:text-cyan-700 transition-colors line-clamp-1">
                        {app.product_name}
                      </h3>
                      <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                        Brand: <strong className="text-slate-700">{app.brand}</strong> • {app.company_name}
                      </p>
                    </div>
                  </div>

                  {/* Key Metrics Grid */}
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-400 text-2xs uppercase block font-bold">Declared MRP:</span>
                      <span className="font-black text-slate-800">₹{app.declared_mrp || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 text-2xs uppercase block font-bold">Declared Qty:</span>
                      <span className="font-black text-slate-800">{app.declared_net_quantity || 'N/A'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-2xs text-slate-500 font-mono px-1">
                    <span>Packaging: <strong className="text-slate-700">{app.packaging_type || 'Pouch / Box'}</strong></span>
                    <span>{app.created_at || 'Recently submitted'}</span>
                  </div>
                </div>

                {/* Footer Action */}
                <div className="pt-3 border-t border-slate-200">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenInspectModal(app);
                    }}
                    className="w-full flex items-center justify-center gap-2 bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-extrabold py-2.5 rounded-xl transition-all shadow-md shadow-cyan-700/20 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Open Compliance Audit & Triage</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Comprehensive Pre-Market Audit Modal */}
      {selectedApp && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-4xl w-full p-6 md:p-8 space-y-6 shadow-2xl animate-fade-in my-8 max-h-[92vh] flex flex-col justify-between">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-cyan-100 text-cyan-700 flex items-center justify-center border border-cyan-200 shrink-0">
                  <Scale className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-lg text-slate-900 flex items-center gap-2">
                    <span>{selectedApp.product_name}</span>
                    <span className="text-2xs font-mono bg-cyan-50 text-cyan-800 px-2 py-0.5 rounded-md uppercase font-bold border border-cyan-300">
                      BRAND APPLICATION #{selectedApp.id}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manufacturer: <strong className="text-slate-800">{selectedApp.company_name}</strong> • Brand: <strong>{selectedApp.brand}</strong> • Category: <strong className="capitalize">{selectedApp.category}</strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedApp(null)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 text-lg rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="space-y-5 overflow-y-auto pr-1">
              {/* Severity Banner */}
              {hasCriticalViolation ? (
                <div className="bg-rose-50 border border-rose-300 p-4 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-rose-900 font-black text-xs uppercase tracking-wide">
                    <AlertOctagon className="w-4 h-4 text-rose-600" />
                    <span>Statutory Critical Breach: Physical Field Inspection Mandated</span>
                  </div>
                  <p className="text-2xs text-rose-950 leading-relaxed font-medium">
                    Critical infraction detected (e.g. Rule 11(2)(c) sticker tampering, altered MRP, or forged credentials). Digital waiver is strictly prohibited. Lead Inspector can dispatch an on-site Field Visit Order (VO).
                  </p>
                </div>
              ) : hasMajorViolation ? (
                <div className="bg-amber-50 border border-amber-300 p-4 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 font-black text-xs uppercase tracking-wide">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Statutory Major Deficiency: Field Inspection Required</span>
                  </div>
                  <p className="text-2xs text-amber-950 leading-relaxed font-medium">
                    Major discrepancy detected (Schedule II numeral font height deficiency &lt; 2.0mm or missing mandatory packer address). Lead Inspector can issue a Field Visit Order to the Sub-Inspector squad.
                  </p>
                </div>
              ) : hasMinorOnly ? (
                <div className="bg-blue-50 border border-blue-300 p-4 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 text-blue-900 font-black text-xs uppercase tracking-wide">
                    <Info className="w-4 h-4 text-blue-600" />
                    <span>Minor Deficiency: Fast-Track Digital Correction Loop</span>
                  </div>
                  <p className="text-2xs text-blue-950 leading-relaxed font-medium">
                    Minor clerical or layout nuances detected. Field visits are <strong>strictly barred</strong> for minor infractions. Choose "Advise Manufacturer" to request a revised digital artwork label.
                  </p>
                </div>
              ) : (
                <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-2xl space-y-1">
                  <div className="flex items-center gap-2 text-emerald-900 font-black text-xs uppercase tracking-wide">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Zero Violations: Packaging Artwork Ready For Clearance</span>
                  </div>
                  <p className="text-2xs text-emerald-950 font-medium">
                    All mandatory Rule 6 declarations, Schedule II font sizes, and packaging details verified. Ready for CLMO digital certificate clearance.
                  </p>
                </div>
              )}

              {/* Artwork & Specs Grid */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Photo */}
                <div className="md:col-span-4 bg-slate-900 border border-slate-200 rounded-2xl overflow-hidden aspect-4/3 flex items-center justify-center relative shadow-inner">
                  <img
                    src={getProductImageUrl(selectedApp) || '/uploads/artwork_sample.png'}
                    alt={selectedApp.product_name}
                    onError={(e) => {
                      if (!e.target.src.includes('artwork_sample.png')) {
                        e.target.src = '/uploads/artwork_sample.png';
                      }
                    }}
                    className="w-full h-full object-contain cursor-zoom-in"
                    onClick={() => setZoomImageUrl(getProductImageUrl(selectedApp) || '/uploads/artwork_sample.png')}
                  />
                  <button
                    onClick={() => setZoomImageUrl(getProductImageUrl(selectedApp) || '/uploads/artwork_sample.png')}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80 transition-all cursor-pointer"
                    title="Zoom Artwork"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Specs */}
                <div className="md:col-span-8 bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono">
                    <div className="bg-white p-2 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-3xs uppercase block font-sans font-bold">Declared MRP</span>
                      <span className="font-bold text-slate-900">₹{selectedApp.declared_mrp || 'N/A'}</span>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-3xs uppercase block font-sans font-bold">Declared Net Qty</span>
                      <span className="font-bold text-slate-900">{selectedApp.declared_net_quantity || 'N/A'}</span>
                    </div>
                    <div className="bg-white p-2 rounded-xl border border-slate-200">
                      <span className="text-slate-400 text-3xs uppercase block font-sans font-bold">Packaging Type</span>
                      <span className="font-bold text-slate-900">{selectedApp.packaging_type || 'Pouch'}</span>
                    </div>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                    <span className="text-slate-500 font-bold text-2xs uppercase block">Enterprise Registration & GSTIN</span>
                    <div className="flex items-center justify-between text-2xs text-slate-700">
                      <span>Company: <strong>{selectedApp.company_name}</strong></span>
                      <span className="font-mono">{selectedApp.gstin_fssai_id || 'GSTIN-27AABCU9603R1ZM'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Statutory Declarations Audit Checklist */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4 text-cyan-600" />
                    <span>LMPC Statutory Declarations Verification (Rule 6 & Schedule II)</span>
                  </h4>
                  <span className="text-3xs text-slate-400">Click to toggle audit status</span>
                </div>

                <div className="space-y-2">
                  {violationsState.map((v, i) => {
                    const isBreach = v.status === 'DETECTED_BREACH';
                    const isCrit = v.severity === 'critical';
                    const isMaj = v.severity === 'major';

                    return (
                      <div
                        key={`viol-item-${i}`}
                        onClick={() => toggleViolationStatus(i)}
                        className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                          isBreach
                            ? isCrit
                              ? 'bg-rose-50/70 border-rose-300'
                              : isMaj
                              ? 'bg-amber-50/70 border-amber-300'
                              : 'bg-blue-50/70 border-blue-300'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-3xs font-mono font-black uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                              {v.rule_code}
                            </span>
                            <span className="font-bold text-xs text-slate-900">{v.title}</span>
                            <span
                              className={`text-3xs font-bold uppercase px-2 py-0.5 rounded-full ${
                                isCrit
                                  ? 'bg-rose-200 text-rose-900'
                                  : isMaj
                                  ? 'bg-amber-200 text-amber-900'
                                  : 'bg-blue-200 text-blue-900'
                              }`}
                            >
                              {v.severity}
                            </span>
                          </div>
                          <p className="text-2xs text-slate-600 leading-relaxed">{v.description}</p>
                        </div>

                        <div className="shrink-0 pt-0.5">
                          {isBreach ? (
                            <span className="text-3xs font-extrabold uppercase bg-rose-600 text-white px-2 py-1 rounded-lg">
                              Flagged Defect
                            </span>
                          ) : (
                            <span className="text-3xs font-extrabold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-1 rounded-lg flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Verified</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Inspector Statutory Notes */}
              <div className="space-y-1.5">
                <label className="text-2xs font-extrabold uppercase text-slate-700 block">
                  Inspector Regulatory Notes & Triage Findings
                </label>
                <textarea
                  value={inspectorNotes}
                  onChange={(e) => setInspectorNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs font-medium p-3 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-cyan-600 focus:outline-none"
                  placeholder="Record formal verification notes for Directorate file..."
                />
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSendToViolationsReview}
                  disabled={verifying}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-purple-900 hover:bg-purple-950 text-white shadow-md shadow-purple-900/30 transition-all flex items-center gap-1.5 cursor-pointer"
                  title="Route application directly to Violations Review"
                >
                  <ShieldAlert className="w-4 h-4 text-purple-300" />
                  <span>Send to Violations Review</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenViolationsModal}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-rose-50 text-rose-700 border border-rose-300 hover:bg-rose-100 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Flag Violations & Demand Docs</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenDeskModal(detectedBreaches[0] || { title: 'Packaging Rectification' })}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-extrabold bg-amber-50 text-amber-700 border border-amber-300 hover:bg-amber-100 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4 text-amber-600" />
                  <span>15-Day Resolution SLA</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                {hasCriticalViolation || hasMajorViolation ? (
                  <button
                    type="button"
                    onClick={handleOpenVisitModal}
                    disabled={verifying}
                    className="px-5 py-2.5 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 transition-all shadow-md shadow-amber-500/30 flex items-center gap-1.5 cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Sanction Field Visit Order</span>
                  </button>
                ) : hasMinorOnly ? (
                  <button
                    type="button"
                    onClick={handleAdviseCorrection}
                    disabled={verifying}
                    className="px-5 py-2.5 rounded-xl text-xs font-black bg-blue-600 hover:bg-blue-700 text-white transition-all shadow-md shadow-blue-600/30 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Advise Brand Owner</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleVerifyDigital}
                    disabled={verifying}
                    className="px-5 py-2.5 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-md shadow-emerald-600/30 flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve & Forward to CLMO</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Field Visit Order Sanction Modal */}
      {showVisitModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs z-60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">Sanction Field Visit Order</h3>
                <p className="text-2xs text-slate-500">Assign on-site physical measurement to Sub-Inspector squad.</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1">Scheduled Date</label>
                <input
                  type="date"
                  value={visitForm.scheduled_date}
                  onChange={(e) => setVisitForm({ ...visitForm, scheduled_date: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-xs"
                />
              </div>

              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1">Plant / Premises Location</label>
                <input
                  type="text"
                  value={visitForm.visit_location_name}
                  onChange={(e) => setVisitForm({ ...visitForm, visit_location_name: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                  placeholder="Facility or packaging unit name"
                />
              </div>

              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1">Statutory Justification</label>
                <textarea
                  value={visitForm.visit_trigger_reason}
                  onChange={(e) => setVisitForm({ ...visitForm, visit_trigger_reason: e.target.value })}
                  rows={2}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  placeholder="Mandatory reason under LMPC Rules 2011..."
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowVisitModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRecommendVisit}
                disabled={verifying}
                className="px-4 py-2 rounded-xl text-xs font-black bg-amber-500 hover:bg-amber-600 text-slate-950 flex items-center gap-1.5"
              >
                {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
                <span>Issue Field Visit Order</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 15-Day Resolution Desk Dispatch Modal */}
      {showDeskModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs z-60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">15-Day Resolution Desk Dispatch</h3>
                <p className="text-2xs text-slate-500">Route statutory defect notice to Brand Owner Rectification Desk.</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1">Defect Directive Text</label>
                <textarea
                  value={deskForm.directive_text}
                  onChange={(e) => setDeskForm({ ...deskForm, directive_text: e.target.value })}
                  rows={3}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                />
              </div>

              <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-3xs text-amber-900">
                <strong>Statutory Cure Clock:</strong> 15 Calendar Days allotted to manufacturer for uploading revised die-line packaging proofs.
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowDeskModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeskDispatch}
                disabled={verifying}
                className="px-4 py-2 rounded-xl text-xs font-black bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5"
              >
                {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Dispatch Directive</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flag Violations & Demand Documents Modal */}
      {showViolationsModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-xs z-60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-base text-slate-900">Flag Violations & Demand Documents</h3>
                <p className="text-2xs text-slate-500">Formal statutory notice with 15-day cure window.</p>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1">Notice Directive</label>
                <textarea
                  value={violationsForm.directive_text}
                  onChange={(e) => setViolationsForm({ ...violationsForm, directive_text: e.target.value })}
                  rows={3}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                />
              </div>

              <div>
                <label className="text-2xs font-extrabold uppercase text-slate-700 block mb-1.5">Mandatory Proofs Demanded</label>
                <div className="space-y-1.5">
                  {[
                    'Corrected Packaging Artwork & High-Res Die-Line (Front & Back)',
                    'NABL / Accredited Laboratory Font Height & Measurement Report',
                    'Rule 27 Manufacturer Legal Undertaking / Affidavit',
                    'Batch Packing Quality Control Ledger & Net Weight Log',
                  ].map((doc) => (
                    <label
                      key={doc}
                      onClick={() => handleToggleDoc(doc)}
                      className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-all text-xs font-medium ${
                        violationsForm.required_docs.includes(doc)
                          ? 'bg-rose-50 border-rose-300 text-rose-950 font-bold'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={violationsForm.required_docs.includes(doc)}
                        onChange={() => {}}
                        className="rounded text-rose-600"
                      />
                      <span>{doc}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowViolationsModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmViolationsWithDocs}
                disabled={verifying}
                className="px-4 py-2 rounded-xl text-xs font-black bg-rose-600 hover:bg-rose-700 text-white flex items-center gap-1.5"
              >
                {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                <span>Dispatch Statutory Demand</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Modal */}
      {zoomImageUrl && (
        <div
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 bg-black/90 backdrop-blur-md z-70 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={zoomImageUrl}
            alt="Packaging Artwork High-Res"
            className="max-w-[90vw] max-h-[90vh] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
