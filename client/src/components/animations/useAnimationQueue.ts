import { useState, useCallback, useRef, useEffect } from 'react';
import { 
  AnimationEvent, 
  AnimationOrchestratorState, 
  generateAnimationId,
  AnimationConfig,
  getAnimationDuration
} from './types';

interface UseAnimationQueueOptions {
  config?: Partial<AnimationConfig>;
  onAnimationStart?: (event: AnimationEvent) => void;
  onAnimationComplete?: (event: AnimationEvent) => void;
}

const DEFAULT_CONFIG: AnimationConfig = {
  enabled: true,
  reducedMotion: false,
  speed: 'normal',
  soundEnabled: true,
};

/**
 * Começa a próxima da fila (menor prioridade primeiro). Com uma já tocando não faz nada:
 * chamado duas vezes seguidas, apagava a animação que tinha acabado de começar.
 */
export function startNext(state: AnimationOrchestratorState): AnimationOrchestratorState {
  if (state.currentAnimation || state.queue.length === 0) return state;
  const [next, ...queue] = [...state.queue].sort((a, b) => (a.priority ?? 10) - (b.priority ?? 10));
  return { currentAnimation: next, queue, isPlaying: true };
}

export function useAnimationQueue(options: UseAnimationQueueOptions = {}) {
  const { 
    config: userConfig, 
    onAnimationStart, 
    onAnimationComplete 
  } = options;

  const config: AnimationConfig = { ...DEFAULT_CONFIG, ...userConfig };
  
  const [state, setState] = useState<AnimationOrchestratorState>({
    currentAnimation: null,
    queue: [],
    isPlaying: false,
  });

  const onStartRef = useRef(onAnimationStart);
  onStartRef.current = onAnimationStart;
  useEffect(() => {
    if (state.currentAnimation) onStartRef.current?.(state.currentAnimation);
  }, [state.currentAnimation]);

  // Adiciona animação à fila
  const enqueue = useCallback((
    event: Omit<AnimationEvent, 'id'> & { id?: string }
  ) => {
    if (!config.enabled) {
      // Se animações desabilitadas, executa callback imediatamente
      event.onComplete?.();
      return;
    }

    const fullEvent: AnimationEvent = {
      ...event,
      id: event.id ?? generateAnimationId(),
    };

    setState(prev => ({
      ...prev,
      queue: [...prev.queue, fullEvent],
    }));
  }, [config.enabled]);

  // Adiciona múltiplas animações
  const enqueueMultiple = useCallback((
    events: (Omit<AnimationEvent, 'id'> & { id?: string })[]
  ) => {
    events.forEach(event => enqueue(event));
  }, [enqueue]);

  // Identidade estável: online a partida redesenha a cada segundo (relógio da vez) e um
  // completar novo a cada render reiniciava os timers das animações, que nunca terminavam
  const currentRef = useRef<AnimationEvent | null>(null);
  currentRef.current = state.currentAnimation;
  const onCompleteRef = useRef(onAnimationComplete);
  onCompleteRef.current = onAnimationComplete;
  const completedIdRef = useRef<string | null>(null);

  // Completa a animação atual (uma vez só por animação)
  const completeCurrentAnimation = useCallback(() => {
    const current = currentRef.current;
    if (current) {
      // Completar duas vezes a mesma animação pularia a próxima da fila
      if (completedIdRef.current === current.id) return;
      completedIdRef.current = current.id;
      onCompleteRef.current?.(current);
      current.onComplete?.();
    }

    setState(prev => ({
      ...prev,
      currentAnimation: null,
      isPlaying: false,
    }));
  }, []);

  // Limpa toda a fila
  const clearQueue = useCallback(() => {
    setState({
      currentAnimation: null,
      queue: [],
      isPlaying: false,
    });
  }, []);

  // Remove animação específica da fila
  const removeFromQueue = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      queue: prev.queue.filter(e => e.id !== id),
    }));
  }, []);

  // Pula animação atual
  const skipCurrent = useCallback(() => {
    const current = state.currentAnimation;
    if (current) {
      current.onComplete?.();
    }
    completeCurrentAnimation();
  }, [state.currentAnimation, completeCurrentAnimation]);

  // Único lugar que começa uma animação: quando há fila e nada tocando
  useEffect(() => {
    if (state.queue.length > 0 && !state.currentAnimation) setState(startNext);
  }, [state.queue.length, state.currentAnimation]);

  // Calcula duração para tipo de animação
  const getDuration = useCallback((type: AnimationEvent['type']) => {
    return getAnimationDuration(type, config);
  }, [config]);

  return {
    // Estado
    currentAnimation: state.currentAnimation,
    queue: state.queue,
    isPlaying: state.isPlaying,
    queueLength: state.queue.length,
    
    // Ações
    enqueue,
    enqueueMultiple,
    completeCurrentAnimation,
    clearQueue,
    removeFromQueue,
    skipCurrent,
    
    // Helpers
    getDuration,
    config,
  };
}
