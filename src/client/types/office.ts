import type * as THREE from 'three';

export type CameraPerspective = 'first_person' | 'third_person';

export type AgentStatus = 'idle' | 'thinking' | 'working' | 'done' | 'error';

export interface AABB {
  id?: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** If false, third-person camera ray will ignore this box (e.g. small low props) */
  blocksCamera?: boolean;
}

export interface WallSegmentConfig {
  id: string;
  /** Center X, Z and dimensions in meters */
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  colorName?: PaletteMaterialName;
  hasWindow?: boolean;
}

export interface DeskStationConfig {
  id: string;
  x: number;
  z: number;
  /** Yaw in radians; 0 means agent sits on -Z side facing +Z, monitor faces agent */
  rotationY: number;
  department: string;
  agent: AgentProfile;
}

export interface PropConfig {
  id: string;
  kind: 'plant' | 'whiteboard' | 'coffee_station' | 'bookshelf' | 'sofa' | 'rug';
  x: number;
  z: number;
  rotationY?: number;
  label?: string;
}

export interface OfficeLayoutConfig {
  name: string;
  floorWidth: number;
  floorDepth: number;
  wallHeight: number;
  playerSpawn: [number, number, number];
  playerSpawnYaw?: number;
  walls: WallSegmentConfig[];
  desks: DeskStationConfig[];
  props: PropConfig[];
}

export type PaletteMaterialName =
  | 'Body'
  | 'Trim'
  | 'Chrome'
  | 'DeskWood'
  | 'DarkMetal'
  | 'WallCream'
  | 'WallAccent'
  | 'FloorTile'
  | 'RugTeal'
  | 'LeafGreen'
  | 'Terracotta'
  | 'FabricNavy'
  | 'CushionCoral'
  | 'SkinWarm'
  | 'ScreenFrame'
  | 'Screen'
  | 'Glow'
  | 'Whiteboard';

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  modelProvider: 'Gemini' | 'OpenAI' | 'Ollama';
  shirtColor: number;
  hairColor: number;
  skinColor?: number;
  /** Optional compiled .glb path in /models/<name>.glb from blender/scripts/ */
  customModelUrl?: string;
  initialStatus: AgentStatus;
  currentTask: string;
  quickPrompts: string[];
}

export interface AgentChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'system';
  text: string;
  timestamp: string;
}

export interface InteractableTarget {
  id: string;
  title: string;
  subtitle: string;
  promptText: string;
  meshRoot: THREE.Object3D;
  getWorldFocusPoint: () => THREE.Vector3;
  onHoverChange?: (hovered: boolean) => void;
  onInteract: () => void;
}
