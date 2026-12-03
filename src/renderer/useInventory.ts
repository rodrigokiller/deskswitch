import { useState, useRef, useCallback, useEffect } from "react";
import { isBuiltIn, finishInputRequest, portCacheMaxAge, reconcile, withPortReading, withReading, type InputReadMode, type InventoryEntry, type Reading } from "../shared/monitor";
import type { SwitchStatus } from "../shared/inputSwitch";
import { entryInputs } from "../shared/monitorInputs";
import { assignmentLevels, hasInput, matchedEntry, type Assignment } from "../shared/profiles";
import type { ImageStatus } from "../shared/imageLevels";
import type { LevelOutcome, SwitchResult } from "./SwitchResults";

export function useInventory() {
  const [entries, setEntries] = useState<InventoryEntry[]>([]),
    [scanning, setScanning] = useState(true),
    [startupComplete, setStartupComplete] = useState(false),
    [progress, setProgress] = useState({ done: 0, total: 0, name: "" }),
    [error, setError] = useState(false),
    [busy, setBusy] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false),
    [results, setResults] = useState<SwitchResult[]>([]);
  const generation = useRef(0),
    scanLock = useRef(true),
    writeLock = useRef(false),
    probeLock = useRef(false),
    mounted = useRef(false);
  const read = useCallback(async (id: string, request: number, mode: InputReadMode) => {
    let reading: Reading;
    try {
      reading = await window.api.readInput(id, mode);
    } catch {
      reading = { input: null, advertised: null, issue: "failed", at: Date.now() };
    }
    if (request === generation.current)
      setEntries((previous) =>
        previous.map((entry) =>
          entry.online && entry.target.id === id
            ? mode === "ports"
              ? withPortReading(entry, { ...reading, portsUnavailable: reading.issue ? true : reading.portsUnavailable })
              : withReading(entry, reading)
            : entry,
        ),
      );
    return reading;
  }, []);
  const refresh = useCallback(
    async (forcePorts = false) => {
      if (!mounted.current || writeLock.current) return;
      const request = ++generation.current;
      scanLock.current = true;
      setScanning(true);
      setError(false);
      setProgress({ done: 0, total: 0, name: "" });
      const refreshPorts: string[] = [];
      try {
        const targets = await window.api.listDisplays();
        if (request !== generation.current) return;
        setEntries((previous) => reconcile(previous, targets));
        for (const [index, target] of targets.entries()) {
          if (request !== generation.current) return;
          setProgress({ done: index, total: targets.length, name: target.name });
          if (!target.pathKnown || isBuiltIn(target)) continue;
          const reading = await read(target.id, request, "current");
          const at = target.cachedPorts?.at;
          if (!reading.advertised && !reading.portsUnavailable && (forcePorts || at === undefined || at > Date.now() || Date.now() - at >= portCacheMaxAge)) refreshPorts.push(target.id);
        }
      } catch {
        if (request === generation.current) {
          setError(true);
          setEntries((previous) => previous.map((entry) => ({ ...entry, stale: true })));
        }
      } finally {
        if (request === generation.current) {
          scanLock.current = false;
          setScanning(false);
          setStartupComplete(true);
        }
      }
      for (const id of refreshPorts) {
        if (!mounted.current || generation.current !== request) break;
        await read(id, request, "ports");
      }
    },
    [read],
  );
  useEffect(() => {
    mounted.current = true;
    // A paired computer or the quick panel switched a monitor: show the result as if a key here had done it.
    const offRemote = window.api.onRemoteSwitch(({ id, input, status }) => {
      const at = Date.now();
      setEntries((previous) => previous.map((item) => (item.online && item.target.id === id ? finishInputRequest({ ...item, pendingInput: input }, input, status, at) : item)));
    });
    // Keep awake reads the inputs again in the background while "on screen" is on: the panel follows those readings,
    // never over a switch still waiting for its own.
    const offReading = window.api.onInputReading(({ id, reading }) =>
      setEntries((previous) => previous.map((item) => (item.online && item.target.id === id && item.pendingInput === null ? withReading(item, reading) : item))),
    );
    // The same monitors with something new attached (inputs the owner declared): readings stay as they are.
    const offTargets = window.api.onDisplayTargets((targets) =>
      setEntries((previous) =>
        previous.map((item) => {
          const target = targets.find((next) => next.id === item.target.id && next.name === item.target.name && next.connector === item.target.connector);
          return target && item.online ? { ...item, target } : item;
        }),
      ),
    );
    let timer: ReturnType<typeof setTimeout>;
    const off = window.api.onTopologyChanged(() => {
      generation.current++;
      scanLock.current = true;
      setScanning(true);
      setProgress({ done: 0, total: 0, name: "" });
      setEntries((previous) => previous.map((entry) => ({ ...entry, stale: true })));
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 250);
    });
    void refresh();
    return () => {
      mounted.current = false;
      off();
      offRemote();
      offReading();
      offTargets();
      clearTimeout(timer);
      generation.current++;
    };
  }, [refresh]);
  async function probe(id: string, mode: InputReadMode = "full") {
    if (scanLock.current || writeLock.current || probeLock.current) return;
    probeLock.current = true;
    setBusy(id);
    try {
      await read(id, generation.current, mode);
    } finally {
      probeLock.current = false;
      if (mounted.current) setBusy(null);
    }
  }
  /** Applies a batch and returns its results, or null when another operation kept it from starting. Every monitor
   * at once: each one answers in its own time and none waits for another. One monitor's own changes keep their order. */
  async function apply(targets: Assignment[]): Promise<SwitchResult[] | null> {
    if (scanLock.current || writeLock.current || probeLock.current || error || !targets.length) return null;
    // Rows keep the order of the batch and appear as each one ends.
    const rows: (SwitchResult | undefined)[] = targets.map(() => undefined);
    const finished = () => rows.filter((row): row is SwitchResult => !!row);
    const show = (index: number, row: SwitchResult) => {
      rows[index] = row;
      if (mounted.current) setResults(finished());
    };
    // The same monitor twice in one batch: the second change waits for the first.
    const lanes = new Map<string, Promise<unknown>>();
    const inLane = (path: string, work: () => Promise<void>) => {
      const next = (lanes.get(path) ?? Promise.resolve()).then(work);
      lanes.set(path, next);
      return next;
    };
    writeLock.current = true;
    const request = generation.current;
    const followUp = new Set<string>();
    let topologyMayHaveChanged = false;
    setSwitching(true);
    setResults([]);
    try {
      // Picture first, on every monitor: switching an input away can leave the monitor out of reach on this connection.
      const outcomes = new Map<string, LevelOutcome[]>();
      await Promise.all(
        targets.map((target, index) =>
          inLane(target.path, async () => {
            const wanted = assignmentLevels(target);
            if (!wanted.length || !mounted.current) return;
            const entry = matchedEntry(target, entries);
            const done: LevelOutcome[] = [];
            for (const [feature, value] of wanted) {
              let status: ImageStatus = "missingTarget";
              if (entry)
                try {
                  status = (await window.api.setPicture(target.path, target.name, feature, value)).status;
                } catch {
                  status = "deliveryUnknown";
                }
              done.push({ feature, value, status });
            }
            outcomes.set(target.path, done);
            if (!hasInput(target)) show(index, { ...target, levelResults: done, ordinal: entry ? entries.indexOf(entry) + 1 : undefined });
          }),
        ),
      );
      lanes.clear();
      // Then every input at once.
      await Promise.all(
        targets.map((target, index) =>
          inLane(target.path, async () => {
            if (!mounted.current || !hasInput(target)) return;
            const entry = matchedEntry(target, entries);
            let status: SwitchStatus = "missingTarget";
            // A monitor with inputs its owner declared goes by them, not by its own list.
            const gate = entry ? entryInputs(entry).issue : null;
            if (gate) status = gate;
            else if (entry) {
              const matches = (item: InventoryEntry) => item.online && item.target.pathKnown && item.target.id === target.path && item.target.name === target.name;
              setEntries((previous) => previous.map((item) => (matches(item) ? { ...item, stale: true, pendingInput: target.input } : item)));
              try {
                status = await window.api.switchInput(target.path, target.name, target.input);
              } catch {
                status = "deliveryUnknown";
              }
              const at = Date.now();
              topologyMayHaveChanged ||= status === "missingTarget";
              if (status === "reportedOtherInput" || status === "sentUnconfirmed" || status === "deliveryUnknown") followUp.add(target.path);
              if (mounted.current) setEntries((previous) => previous.map((item) => (matches(item) ? finishInputRequest(item, target.input, status, at) : item)));
            }
            show(index, { ...target, status, levelResults: outcomes.get(target.path), ordinal: entry ? entries.indexOf(entry) + 1 : undefined });
          }),
        ),
      );
    } finally {
      writeLock.current = false;
      if (mounted.current) {
        setSwitching(false);
        if (topologyMayHaveChanged || request !== generation.current) await refresh();
        else
          for (const id of followUp) {
            if (!mounted.current || generation.current !== request || writeLock.current) break;
            await read(id, request, "current");
          }
      }
    }
    return finished();
  }
  /** A batch with no monitor to change (a profile that only sets Keep awake) still replaces the last results. */
  function clearResults() {
    if (!writeLock.current) setResults([]);
  }
  return { entries, refresh, scanning, startupComplete, progress, error, busy, probe, switching, apply, results, clearResults };
}
