import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Activity, AlertTriangle, CheckCircle, TrendingUp, Globe } from "lucide-react";
import GlassCard from "../components/ui/GlassCard";
import AudioWaveform from "../components/predictive/AudioWaveform";
import AudioRecorder from "../components/predictive/AudioRecorder";
import AnalysisHistory from "../components/predictive/AnalysisHistory";
import AnalysisDetails from "../components/predictive/AnalysisDetails";
import CustomerFeedback, { FeedbackModal } from "../components/feedback/CustomerFeedback";
import EthanolGoldenTicket from "../components/ethanol/EthanolGoldenTicket";
import EthanolResultModal from "../components/ethanol/EthanolResultModal";
import { useEthanolFeature } from "@/contexts/EthanolFeatureContext";
import { screenForEthanolIndicators } from "@/lib/ethanolScreening";
import { toast } from 'sonner';
import { LANGUAGES } from '@/utils/voice';
import { supabase } from '../lib/supabase';
import { useAuth } from '@/contexts/AuthContext';

export default function PredictiveMaintenance() {
  const { user, loading: authLoading } = useAuth();
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [analyses, setAnalyses] = useState([]);
  const [analysesLoading, setAnalysesLoading] = useState(false);

  const [selectedAnalysis, setSelectedAnalysis] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [analyser, setAnalyser] = useState(null);
  const [audioContext, setAudioContext] = useState(null);

  // Voice & Language State — default English (US)
  const [language, setLanguage] = useState('en-US');

  // ─── Ethanol Contamination Check (optional, globally flagged) ─────────────
  // Purely additive: reads the anomaly results the core engine already
  // produced. Nothing here touches capture, inference or classification.
  const { enabled: ethanolEnabled } = useEthanolFeature();
  const [showEthanolTicket, setShowEthanolTicket] = useState(false);
  const [ethanolTicketDismissed, setEthanolTicketDismissed] = useState(false);
  const [ethanolResult, setEthanolResult] = useState(null);

  useEffect(() => {
    // Offer the ticket once per session, only while globally enabled.
    if (ethanolEnabled && !ethanolTicketDismissed) {
      const t = setTimeout(() => setShowEthanolTicket(true), 1200);
      return () => clearTimeout(t);
    }
    // Disabling mid-session tears the promo down immediately — no residue.
    if (!ethanolEnabled) {
      setShowEthanolTicket(false);
      setEthanolResult(null);
    }
  }, [ethanolEnabled, ethanolTicketDismissed]);

  const dismissEthanolTicket = useCallback(() => {
    setShowEthanolTicket(false);
    setEthanolTicketDismissed(true); // never re-prompt this session
  }, []);

  // Handle to the recorder's EXISTING start/stop (registered by AudioRecorder).
  const recorderControlsRef = useRef(null);
  // Armed = the session that completes next should receive the ethanol
  // interpretation. Ref (not state) so handleRecordingComplete never sees a
  // stale closure.
  const ethanolArmedRef = useRef(false);

  // CHECK NOW → run the EXISTING recording flow (same mic, same waveform,
  // same pipeline, same Stop button), then interpret the finished result.
  const runEthanolCheck = useCallback(() => {
    setShowEthanolTicket(false);
    setEthanolTicketDismissed(true);
    const controls = recorderControlsRef.current;
    if (controls && !controls.isRecording()) {
      ethanolArmedRef.current = true;
      controls.start(); // synchronous with the Check Now tap — gesture intact
      toast.info('Ethanol Check started', {
        description: 'Recording with the standard Vroomie engine — press Stop when done.',
        duration: 5000,
      });
    } else if (controls && controls.isRecording()) {
      // A session is already running — interpret it when it finishes.
      ethanolArmedRef.current = true;
      toast.info('Ethanol Check will use the recording in progress.');
    } else {
      // Recorder not mounted (should not happen on this page) — fall back to
      // screening the most recent completed analysis rather than doing nothing.
      const latest = analyses && analyses.length > 0 ? analyses[0] : null;
      setEthanolResult(screenForEthanolIndicators(latest?.anomalies_detected || []));
    }
  }, [analyses]);

  // ─── Post-recording feedback popup ────────────────────────────────
  // Trigger: recording stops → 5s of NO interaction → show modal
  // Cancel:  any click / touchstart / keydown cancels the popup for this session
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const feedbackTimerRef = useRef(null);
  const interactionListenersAttached = useRef(false);
  // Stable ref to the handler so addEventListener/removeEventListener pair correctly
  const cancelFeedbackTimerRef = useRef(null);

  // Remove global interaction listeners — uses stable ref so removal always works
  const removeInteractionListeners = useCallback(() => {
    if (!interactionListenersAttached.current) return;
    const handler = cancelFeedbackTimerRef.current;
    if (handler) {
      window.removeEventListener('click',      handler);
      window.removeEventListener('touchstart', handler);
      window.removeEventListener('keydown',    handler);
    }
    interactionListenersAttached.current = false;
    console.log('[Vroomie Feedback] Interaction listeners removed.');
  }, []);

  // Assign stable handler once on mount
  useEffect(() => {
    cancelFeedbackTimerRef.current = () => {
      // User interacted DURING the 5s window → cancel the popup entirely for this session
      console.log('[Vroomie Feedback] User interaction detected — cancelling feedback popup.');
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      removeInteractionListeners();
    };
  }, [removeInteractionListeners]);

  // ─── Data fetching: signed-in user's analyses ─────────────────────────────
  // Reports are fetched ONLY from persisted DB entries, NEVER generated on render.
  useEffect(() => {
    let isMounted = true;

    if (authLoading) {
      setAnalysesLoading(true);
      return () => { isMounted = false; };
    }

    if (!user?.id) {
      setAnalyses([]);
      setAnalysesLoading(false);
      return () => { isMounted = false; };
    }

    setAnalysesLoading(true);

    const fetchAnalyses = async () => {
      try {
        const { data, error } = await supabase
          .from('analyses')
          .select('*')
          .eq('user_id', user.id)
          .neq('status', 'rejected') // abort-telemetry rows are diagnostics, not user history
          .order('created_at', { ascending: false })
          .limit(50);

        if (error) throw error;
        if (isMounted) {
          // LOG VALIDATION: print all timestamps to prove uniqueness
          console.group('[Vroomie] Timestamp Validation — Initial Load');
          (data || []).forEach((row, i) => {
            console.log(`Row ${i + 1}: id=${row.id?.substring(0, 8)} | created_at=${row.created_at}`);
          });
          const tsList = (data || []).map(r => r.created_at);
          const uniqueTs = new Set(tsList);
          if (uniqueTs.size === tsList.length) {
            console.log(`✅ PASS: All ${tsList.length} timestamps are UNIQUE`);
          } else {
            console.warn(`❌ FAIL: ${tsList.length - uniqueTs.size} duplicate timestamp(s) found!`);
          }
          console.groupEnd();

          // Always use server-assigned created_at — never regenerate on refresh
          setAnalyses((data || []).map(row => ({ ...row, created_date: row.created_at })));
        }
      } catch (err) {
        console.error('Error fetching analyses:', err);
      } finally {
        if (isMounted) setAnalysesLoading(false);
      }
    };

    fetchAnalyses();

    // Realtime: push new rows automatically — triggered ONLY by recording completion.
    // Deduplicates by id to prevent double-entry when refetch also runs.
    const channel = supabase
      .channel(`realtime:analyses:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'analyses', filter: `user_id=eq.${user.id}` },
        (payload) => {
          if (isMounted) {
            // Abort-telemetry rows (status 'rejected') are remote diagnostics —
            // never surface them as user sessions.
            if (payload.new?.status === 'rejected') return;
            const newRow = { ...payload.new, created_date: payload.new.created_at };
            console.log(`[Vroomie Realtime] New row pushed: id=${newRow.id?.substring(0,8)} created_at=${newRow.created_at}`);
            // Deduplicate: only prepend if this id isn't already present
            setAnalyses(prev => {
              if (prev.some(r => r.id === newRow.id)) return prev;
              return [newRow, ...prev];
            });
            toast.success('New diagnostic session recorded.');
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      supabase.removeChannel(channel);
    };
  }, [authLoading, user?.id]);

  const refetchAnalyses = async () => {
    if (!user?.id) {
      setAnalyses([]);
      return;
    }
    setAnalysesLoading(true);
    try {
      const { data } = await supabase
        .from('analyses')
        .select('*')
        .eq('user_id', user.id)
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })
        .limit(50);

      // LOG VALIDATION: print timestamps on every refetch
      console.group('[Vroomie] Timestamp Validation — Refetch');
      (data || []).forEach((row, i) => {
        console.log(`Row ${i + 1}: id=${row.id?.substring(0, 8)} | created_at=${row.created_at}`);
      });
      const tsList = (data || []).map(r => r.created_at);
      const uniqueTs = new Set(tsList);
      console.log(uniqueTs.size === tsList.length
        ? `✅ PASS: All ${tsList.length} timestamps are UNIQUE`
        : `❌ FAIL: ${tsList.length - uniqueTs.size} duplicate(s) detected`);
      console.groupEnd();

      // Full overwrite (authoritative DB state) — no dedup needed here
      setAnalyses((data || []).map(row => ({ ...row, created_date: row.created_at })));
    } finally {
      setAnalysesLoading(false);
    }
  };

  // Calculate stats from analyses
  const stats = React.useMemo(() => {
    const total = analyses.length;
    const flagged = analyses.filter(a => a.status === 'flagged').length;
    const avgConfidence = analyses.length > 0
      ? analyses.reduce((sum, a) => sum + (a.confidence_score || 0), 0) / analyses.length
      : 0;

    const recentAnalysis = analyses[0];
    const overallHealth = recentAnalysis?.analysis_result?.overall_health || 'unknown';

    return { total, flagged, avgConfidence, overallHealth };
  }, [analyses]);

  // Called when AudioRecorder's async mic init succeeds — wire live analyser into AudioWaveform
  const handleAnalyserReady = useCallback((ctx, analyserNode) => {
    setAudioContext(ctx);
    setAnalyser(analyserNode);
    setIsRecording(true); // ensure parent state matches AudioRecorder's internal state
  }, []);

  const handleRecordingComplete = (result) => {
    setIsRecording(false);
    setAnalyser(null);
    setAudioContext(null);

    // Was this session initiated (or adopted) by the Ethanol Check?
    const ethanolSession = ethanolArmedRef.current;
    ethanolArmedRef.current = false;

    if (result && result.id) {
      setAnalyses(prev => {
        if (prev.some(r => r.id === result.id)) return prev;
        return [result, ...prev];
      });
      if (ethanolSession) {
        // Ethanol flow: interpret the finished CORE result. The screening is a
        // pure consumer — the anomaly classification above is untouched.
        setEthanolResult(screenForEthanolIndicators(result.anomalies_detected || []));
      } else {
        setSelectedAnalysis(result);
      }
    } else if (ethanolSession) {
      // Session aborted (silence / no vehicle audio / engine error) — the
      // recorder already toasted the specific reason.
      toast.info('Ethanol Check could not complete', {
        description: 'The recording produced no analysable vehicle audio. Please try again.',
      });
    }

    // ── Inactivity-based feedback popup ────────────────────────────────────
    // Behavior: If user does NOTHING for 5 seconds after stopping → show popup.
    // If user interacts AT ALL during those 5 seconds → cancel popup entirely.

    // Clear any existing timer from a previous stop
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    // Remove any leftover listeners from prior session
    removeInteractionListeners();

    console.log('[Vroomie Feedback] Recording stopped. Inactivity timer started (5s)...');

    // Start fresh 5-second inactivity countdown
    feedbackTimerRef.current = setTimeout(() => {
      console.log('[Vroomie Feedback] 5s of inactivity elapsed → showing feedback popup.');
      removeInteractionListeners();
      setShowFeedbackModal(true);
    }, 5000);

    // Attach stable-ref listener: any interaction cancels the popup
    const handler = cancelFeedbackTimerRef.current;
    if (handler && !interactionListenersAttached.current) {
      window.addEventListener('click',      handler);
      window.addEventListener('touchstart', handler, { passive: true });
      window.addEventListener('keydown',    handler);
      interactionListenersAttached.current = true;
      console.log('[Vroomie Feedback] Interaction listeners attached.');
    }
  };

  // Cancel the feedback timer and listeners whenever recording restarts
  const handleRecordingStart = () => {
    setIsRecording(true);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    removeInteractionListeners();
    setShowFeedbackModal(false);
  };

  const handleClearHistory = async () => {
    if (!user?.id) {
      toast.error('Sign in to manage diagnostic history.');
      return;
    }
    const confirmed = window.confirm(
      'This will permanently delete ALL diagnostic records. This cannot be undone. Continue?'
    );
    if (!confirmed) return;

    try {
      // RLS enforces this ownership boundary server-side as well.
      const { error } = await supabase
        .from('analyses')
        .delete()
        .eq('user_id', user.id)
        .gte('created_at', '2000-01-01');

      if (error) throw error;

      setAnalyses([]);
      toast.success('All diagnostic records cleared.');
    } catch (err) {
      console.error('Failed to clear history:', err);
      toast.error('Unable to clear records. Check Supabase RLS policies.');
    }
  };

  const handleAnomalyDetected = (anomaly) => {
    toast.warning(`${(anomaly?.severity || 'detected').toUpperCase()} anomaly detected!`, {
      description: anomaly.type,
      duration: 5000,
    });
  };

  return (
    <>
    <div className="min-h-screen py-6 md:py-12 px-2 md:px-4 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-4 md:mb-8"
        >
          <div className="flex flex-col items-center">
            <div className="w-full flex justify-between items-start mb-2 px-2">
              {/* Language Selector */}
              <div className="relative group">
                <button className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-colors text-xs text-gray-300">
                  <Globe className="w-3 h-3" />
                  <span>{LANGUAGES.find(l => l.code === language)?.name || language}</span>
                </button>

                <div className="absolute top-full left-0 mt-2 py-2 w-40 bg-zinc-900 border border-white/10 rounded-xl shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all z-50">
                  {LANGUAGES.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => setLanguage(lang.code)}
                      className={`w-full text-left px-4 py-2 text-xs hover:bg-white/10 transition-colors ${language === lang.code ? 'text-yellow-300' : 'text-gray-400'}`}
                    >
                      {lang.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-8"></div>
            </div>

            <div className="inline-flex items-center gap-2 backdrop-blur-md bg-yellow-300/10 border border-yellow-300/30 rounded-full px-3 md:px-4 py-1.5 md:py-2 mb-3 md:mb-6">
              <Activity className="w-3 h-3 md:w-4 md:h-4 text-yellow-300" />
              <span className="text-yellow-300 text-xs md:text-sm font-medium">AI-Powered Diagnostics</span>
            </div>
          </div>
          <h1 className="text-3xl md:text-5xl lg:text-7xl font-bold mb-2 md:mb-4 tracking-tight">
            <span className="bg-gradient-to-r from-yellow-300 via-yellow-100 to-white bg-clip-text text-transparent">
              Instant Car Health Checkup
            </span>
          </h1>
          <p className="text-sm md:text-xl text-gray-400 max-w-3xl mx-auto px-4 mt-4">
            Real-time engine audio analysis. Detect issues in seconds.
          </p>
        </motion.div>

        {/* Vehicle Details (Optional) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6 max-w-2xl mx-auto"
        >
          <div className="bg-white/5 border border-white/10 rounded-xl p-4 backdrop-blur-sm">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs text-yellow-300 font-medium px-2 py-0.5 bg-yellow-300/10 rounded-full border border-yellow-300/20">Optional</span>
              <p className="text-sm text-gray-300 font-medium">Add Vehicle Details for Better Accuracy</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <input
                type="text"
                placeholder="Car Name (e.g., Honda City)"
                className="bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-300/50 transition-colors"
              />
              <input
                type="text"
                placeholder="VIN / Reg Number"
                className="bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-yellow-300/50 transition-colors"
              />
            </div>
          </div>
        </motion.div>

        {/* MAIN ACTION: Large ECG Visualizer */}
        <div className="mb-8">
          <GlassCard className="p-1 mx-auto max-w-5xl">
            <div className="relative bg-zinc-950/80 rounded-xl overflow-hidden border border-yellow-300/20 shadow-2xl shadow-yellow-900/20 h-[400px] md:h-[500px]">
              {/* Overlay Content */}
              <div className="absolute top-4 left-4 z-10 flex items-center gap-3">
                <div className="flex items-center gap-2 px-3 py-1 bg-black/40 backdrop-blur-md rounded-full border border-white/10">
                  <Activity className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span className="text-xs font-medium text-emerald-400">System Ready</span>
                </div>
                {isRecording && (
                  <div className="flex items-center gap-2 px-3 py-1 bg-red-500/20 backdrop-blur-md rounded-full border border-red-500/30 animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    <span className="text-xs font-medium text-red-400">Device Listening...</span>
                  </div>
                )}
              </div>

              <AudioWaveform
                audioContext={audioContext}
                analyser={analyser}
                isRecording={isRecording}
                anomalies={selectedAnalysis?.anomalies_detected || []}
                duration={selectedAnalysis?.duration_seconds || 0}
                onAnomalyDetected={handleAnomalyDetected}
              />

              {/* Centered Recorder Button if not recording */}
              <div className="absolute bottom-8 left-0 right-0 flex justify-center z-20 pointer-events-none">
                <div className="pointer-events-auto">
                  {/* Audio Recorder Controls - Passing language and implicit vehicle ID */}
                  <AudioRecorder
                    vehicleId={selectedVehicle?.id || 'guest-vehicle'}
                    onRecordingComplete={handleRecordingComplete}
                    onRecordingStart={handleRecordingStart}
                    onAnalyserReady={handleAnalyserReady}
                    language={language}
                    onRegisterControls={(controls) => { recorderControlsRef.current = controls; }}
                  />
                </div>
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Latest Analysis */}
        <div className="grid grid-cols-1 gap-3 md:gap-6">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="lg:col-span-3"
          >
            <AnalysisHistory
              analyses={analyses}
              isLoading={analysesLoading}
              onSelectAnalysis={setSelectedAnalysis}
              isDashboard={true}
            />
          </motion.div>
        </div>

        {/* Analysis Details Modal */}
        <AnimatePresence>
          {selectedAnalysis && (
            <AnalysisDetails
              analysis={selectedAnalysis}
              onClose={() => setSelectedAnalysis(null)}
            />
          )}
        </AnimatePresence>

        {/* ── Ethanol Contamination Check (renders nothing when disabled) ── */}
        {ethanolEnabled && (
          <>
            <EthanolGoldenTicket
              open={showEthanolTicket}
              onCheckNow={runEthanolCheck}
              onDismiss={dismissEthanolTicket}
            />
            <EthanolResultModal
              open={!!ethanolResult}
              result={ethanolResult}
              onClose={() => setEthanolResult(null)}
              onViewReport={() => {
                setEthanolResult(null);
                if (analyses && analyses.length > 0) setSelectedAnalysis(analyses[0]);
              }}
            />
          </>
        )}

        {/* How It Works */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="mt-6 md:mt-12"
        >
          <GlassCard className="p-4 md:p-8">
            <h3 className="text-xl md:text-2xl font-bold text-white mb-4 md:mb-6">How Real-Time ECG Monitoring Works</h3>
            <div className="grid md:grid-cols-3 gap-4 md:gap-6">
              <div>
                <div className="text-yellow-300 font-bold text-base md:text-lg mb-2">1. Listen</div>
                <p className="text-gray-400 text-xs md:text-sm">
                  Real-time audio capture with live ECG-style waveform. Watch your engine's "heartbeat" as it runs.
                </p>
              </div>
              <div>
                <div className="text-yellow-300 font-bold text-base md:text-lg mb-2">2. Analyze</div>
                <p className="text-gray-400 text-xs md:text-sm">
                  AI analyzes frequency patterns instantly, detecting anomalies in real-time with audio alerts.
                </p>
              </div>
              <div>
                <div className="text-yellow-300 font-bold text-base md:text-lg mb-2">3. Prevent</div>
                <p className="text-gray-400 text-xs md:text-sm">
                  Get immediate warnings for critical issues. Review detailed reports when you exit the vehicle.
                </p>
              </div>
            </div>
          </GlassCard>
        </motion.div>

        {/* ─── Customer Feedback ─────────────────────────────────────────── */}
        <CustomerFeedback />

      </div>
    </div>

    {/* ─── Post-recording feedback popup (outside page scroll container) ────── */}
    {/* Triggered 5s after recording stops. Doesn't block any UI. */}
    <FeedbackModal
      isOpen={showFeedbackModal}
      onClose={() => {
        setShowFeedbackModal(false);
        if (feedbackTimerRef.current) {
          clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = null;
        }
      }}
    />
    </>
  );
}
