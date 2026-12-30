export type FormStatus = 'good' | 'warning' | 'high';

export type VoiceCuePriority = 'high' | 'normal';

export interface CoachingFeedbackMeta {
  code: string;
  joint: string;
  issue: string;
  cue: string;
  severity: 'warning' | 'high';
  priority: VoiceCuePriority;
}

export interface MistakeFeedItem {
  id: string;
  timestampSec: number;
  joint: string;
  issue: string;
  cue: string;
  severity: 'warning' | 'high';
  code: string;
}

export interface JointAngleReadout {
  label: string;
  value: string;
  status: FormStatus;
}

type AnalyzerSeverity = 'info' | 'attention' | 'alert';

interface AngleLabelInput {
  label: string;
  valueDeg: number;
  status: 'good' | 'attention' | 'alert';
}

const FAULT_METADATA: Readonly<Record<string, Omit<CoachingFeedbackMeta, 'code'>>> = {
  // Squat
  'squat-depth': {
    joint: 'knee',
    issue: 'Shallow squat depth',
    cue: 'Go slightly deeper',
    severity: 'warning',
    priority: 'normal',
  },
  'squat-torso': {
    joint: 'torso',
    issue: 'Excessive forward lean',
    cue: 'Keep your back straight',
    severity: 'high',
    priority: 'high',
  },
  'squat-knees': {
    joint: 'knee',
    issue: 'Knees tracking inward',
    cue: 'Push your knees outward over your toes',
    severity: 'high',
    priority: 'high',
  },
  'squat-symmetry': {
    joint: 'knee',
    issue: 'Asymmetric knee bend',
    cue: 'Keep both knees balanced',
    severity: 'warning',
    priority: 'normal',
  },

  // Sit-up
  'situp-speed': {
    joint: 'torso',
    issue: 'Rep speed too fast',
    cue: 'Control the descent',
    severity: 'warning',
    priority: 'normal',
  },
  'situp-rom': {
    joint: 'hip',
    issue: 'Short range of motion',
    cue: 'Come up slightly higher',
    severity: 'warning',
    priority: 'normal',
  },
  'situp-control': {
    joint: 'torso',
    issue: 'Inconsistent torso control',
    cue: 'Keep your movement controlled',
    severity: 'warning',
    priority: 'normal',
  },

  // Deadlift
  'deadlift-torso': {
    joint: 'torso',
    issue: 'Torso angle shifting',
    cue: 'Keep your back straight',
    severity: 'high',
    priority: 'high',
  },
  'deadlift-hinge': {
    joint: 'hip',
    issue: 'Uneven hip hinge timing',
    cue: 'Hinge smoothly through your hips',
    severity: 'warning',
    priority: 'normal',
  },

  // Bench Press
  'bench-symmetry': {
    joint: 'elbow',
    issue: 'Uneven pressing arms',
    cue: 'Press evenly with both arms',
    severity: 'warning',
    priority: 'normal',
  },
  'bench-stack': {
    joint: 'wrist',
    issue: 'Wrists not stacked over elbows',
    cue: 'Stack your wrists over your elbows',
    severity: 'high',
    priority: 'high',
  },

  // Planche Lean
  'planche-elbow': {
    joint: 'elbow',
    issue: 'Elbows bending under load',
    cue: 'Lock your elbows straight',
    severity: 'high',
    priority: 'high',
  },
  'planche-hip-sag': {
    joint: 'hip',
    issue: 'Hip line sagging',
    cue: 'Lift your hips into line',
    severity: 'high',
    priority: 'high',
  },
  'planche-lean': {
    joint: 'shoulder',
    issue: 'Insufficient shoulder lean',
    cue: 'Shift shoulders slightly forward',
    severity: 'warning',
    priority: 'normal',
  },

  // Front Lever Raise
  'fl-hip-drop': {
    joint: 'hip',
    issue: 'Hips dropping below line',
    cue: 'Keep hips aligned with shoulders',
    severity: 'high',
    priority: 'high',
  },
  'fl-knee': {
    joint: 'knee',
    issue: 'Bent knees during lever',
    cue: 'Straighten your knees',
    severity: 'warning',
    priority: 'normal',
  },

  // L-Sit
  'lsit-knee': {
    joint: 'knee',
    issue: 'Knees bending during hold',
    cue: 'Keep your knees locked straight',
    severity: 'warning',
    priority: 'normal',
  },
  'lsit-legs': {
    joint: 'hip',
    issue: 'Uneven leg height',
    cue: 'Keep both legs level',
    severity: 'warning',
    priority: 'normal',
  },
};

function inferJointFromText(code: string, message: string): string {
  const text = `${code} ${message}`.toLowerCase();
  if (text.includes('wrist')) return 'wrist';
  if (text.includes('elbow')) return 'elbow';
  if (text.includes('shoulder')) return 'shoulder';
  if (text.includes('torso') || text.includes('back')) return 'torso';
  if (text.includes('hip') || text.includes('hinge')) return 'hip';
  if (text.includes('knee')) return 'knee';
  if (text.includes('ankle') || text.includes('foot')) return 'ankle';
  return 'form';
}

export function getCoachingFeedbackMeta(
  code: string,
  fallbackMessage: string,
  analyzerSeverity: AnalyzerSeverity
): CoachingFeedbackMeta | null {
  if (analyzerSeverity === 'info' || code === 'camera-position') {
    return null;
  }

  const mapped = FAULT_METADATA[code];
  if (mapped) {
    return {
      code,
      joint: mapped.joint,
      issue: mapped.issue,
      cue: mapped.cue,
      severity: mapped.severity,
      priority: mapped.priority,
    };
  }

  const cleaned = fallbackMessage.trim() || 'Adjust your form';
  const severity: 'warning' | 'high' = analyzerSeverity === 'alert' ? 'high' : 'warning';
  return {
    code,
    joint: inferJointFromText(code, cleaned),
    issue: cleaned,
    cue: cleaned,
    severity,
    priority: severity === 'high' ? 'high' : 'normal',
  };
}

export function deriveFormStatus(
  activeMetas: CoachingFeedbackMeta[],
  formScore: number | null,
  isLowConfidence: boolean
): FormStatus {
  if (activeMetas.some((meta) => meta.severity === 'high')) {
    return 'high';
  }
  if (isLowConfidence || activeMetas.length > 0) {
    return 'warning';
  }
  if (formScore !== null && Number.isFinite(formScore)) {
    if (formScore < 60) return 'high';
    if (formScore < 75) return 'warning';
    return 'good';
  }
  return 'good';
}

function mapAngleStatus(status: 'good' | 'attention' | 'alert'): FormStatus {
  if (status === 'alert') return 'high';
  if (status === 'attention') return 'warning';
  return 'good';
}

export function buildJointAngleReadouts(
  metrics: Record<string, number | string>,
  angleLabels: Array<AngleLabelInput>
): JointAngleReadout[] {
  const readouts: JointAngleReadout[] = [];
  const coveredPrefixes: string[] = [];

  for (const angle of angleLabels) {
    const label = angle.label.trim();
    if (!label || !Number.isFinite(angle.valueDeg)) {
      continue;
    }
    readouts.push({
      label,
      value: `${Math.round(angle.valueDeg)}°`,
      status: mapAngleStatus(angle.status),
    });
    coveredPrefixes.push(label.toLowerCase());
  }

  for (const [rawLabel, rawValue] of Object.entries(metrics)) {
    const label = rawLabel.trim();
    if (!label) {
      continue;
    }
    const lower = label.toLowerCase();
    const isCovered = coveredPrefixes.some(
      (prefix) => lower === prefix || lower === `${prefix} angle` || lower === `${prefix} lock`
    );
    if (isCovered) {
      continue;
    }
    const value = typeof rawValue === 'number' && Number.isFinite(rawValue)
      ? `${Math.round(rawValue)}`
      : String(rawValue);
    readouts.push({
      label,
      value,
      status: 'good',
    });
  }

  return readouts;
}

export function formatTimestampSec(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalSeconds = Math.floor(safe);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestampPrecise(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalTenths = Math.round(safe * 10);
  const mins = Math.floor(totalTenths / 600);
  const secs = Math.floor((totalTenths % 600) / 10);
  const tenths = totalTenths % 10;
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
}
