import { useNavigation } from "@react-navigation/native";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Alert,
  Animated,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type GestureResponderEvent,
} from "react-native";
import { api, type Job, type OtherInstance, type Remote, type Run } from "../api";
import { CardMenu, type CardAction, type CardEntry } from "../CardMenu";
import { jobMenu } from "../jobMenu";
import { clock } from "../clock";
import { GLYPH, Glyph } from "../glyphs";
import { markForSide } from "../jobMark";
import { groupFindings, shortLine, type Finding } from "../../../web/src/lib/anomalies";
import { describeCadence, readCadence } from "../../../web/src/lib/cadence";
import { failureLine } from "../../../web/src/lib/failure";
import { unreachedLine } from "../../../web/src/lib/outOfReach";
import { jobCopy } from "../../../web/src/lib/jobCopy.data";
import { jobStatus, type JobStatus } from "../../../web/src/lib/jobList";
import { byJobOrder, stepJob } from "../../../web/src/lib/jobOrder";
import { mayRun, mayRunAll } from "../fileAccess";
import { barFit, jobsBar, type BarButton } from "../jobsBar";
import { useT, type T } from "../i18n";
import { listOffered, MARK_WORD, markTone, shownJobView, type MarkTone } from "../jobView";
import { ListHead, type Head } from "../listHead";
import { animateNext, useMotion } from "../motion";
import type { Nav, JobsStack } from "../nav";
import { RunProgress, useRunProgress, type Progress } from "../progress";
import { MoveScope, MovingCell, useHoldToMove } from "../reorder";
import { useFrame } from "../frame";
import { useOtherInstances, useRemoteRun } from "../otherInstances";
import { kindName } from "../pairing";
import { floatingInset } from "../layout";
import { useAppearance, useEngineSettings } from "../settings";
import { sidePair } from "../sides";
import { SideRow, sideMark } from "../sideRow";
import { space, text, TOUCH } from "../theme";
import { useEngineEvents } from "../useEngine";
import { useWaiting } from "../waiting";
import { WayGlyph, wayLabel, wayOf } from "../way";
import {
  Badge,
  Button,
  Caption,
  Card,
  CardHead,
  Empty,
  FAB_ROOM,
  Floating,
  ListEnd,
  ListPiece,
  ListTop,
  MovingList,
  Press,
  useHue,
  useSideRoom,
  useTheme,
} from "../ui";

/** The last run's column on a phone, and the two buttons at a row's end. */
const LAST_COLUMN = 84;
const ROW_BUTTONS = 68;

/** Beside the side bar, the schedule's column and the last run's. */
const WIDE_SCHEDULE = 200;
const WIDE_LAST = 160;

/** A line of the list by instance: a job of this phone, one of another instance, or the title of an instance's section. */
type Line =
  | { key: string; kind: "section"; title: string }
  | { key: string; kind: "local"; job: Job; index: number }
  | { key: string; kind: "remote"; job: Job; instance: OtherInstance; index: number };

/**
 * Adds a copy of a job without asking, since deleting the copy undoes it, and
 * returns the copy's name. The copy starts held; see jobCopy.data.ts.
 */
export async function duplicateJob(name: string, t: T): Promise<string | undefined> {
  const config = await api.config();
  const source = config.jobs.find((j) => j.name === name);
  if (!source) return undefined;
  const copy = jobCopy(source, config.jobs.map((j) => j.name), t("edit.copySuffix"), t("edit.newJob"));
  await api.writeConfig({ ...config, jobs: [...config.jobs, copy] });
  return copy.name;
}

/**
 * The job list: one card per job with its sides, its one status, Run now and
 * More, or one row per job in the compact view. Once another instance
 * answers, the list by instance can be chosen too: every job under column
 * heads, a section per instance. A long press lifts a job and the finger
 * carries it to its new place.
 */
export function Jobs() {
  const nav = useNavigation<Nav<JobsStack>>();
  const { t } = useT();
  const { p, accent } = useTheme();
  const { intensity: motion } = useMotion();
  const waiting = useWaiting();
  const progress = useRunProgress();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  /** The targets behind the sides, for the cards' logos. */
  const [remotes, setRemotes] = useState<Remote[]>([]);
  useEffect(() => {
    // Refetched on focus, so a target created in another tab gets its logo.
    const stop = nav.addListener("focus", () => {
      api.storage().then((list) => setRemotes(list.remotes), () => {});
    });
    return stop;
  }, [nav]);

  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { pickedJobView, layout } = useAppearance();
  const engine = useEngineSettings(true);
  // A moved job keeps its new place until the engine has the order and the
  // list has been read again.
  const [order, setOrder] = useState<string[] | null>(null);
  const { refresh } = waiting;
  const others = useOtherInstances();
  const { wide } = useFrame();

  const load = useCallback(async () => {
    try {
      setJobs(await api.jobs());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const stop = nav.addListener("focus", () => {
      void load();
      refresh();
    });
    return stop;
  }, [nav, load, refresh]);

  useEngineEvents(true, load);

  // Animates a job starting or stopping. Keyed on the running set, so a
  // refetch of the same jobs does not animate.
  const roster = (jobs ?? []).filter((j) => j.running).map((j) => j.name).join("\n");
  useEffect(() => {
    animateNext(motion);
  }, [roster, motion]);

  const act = async (job: Job) => {
    setBusy(job.name);
    try {
      if (job.running) await api.stop(job.name);
      else if (await mayRun([job.left, job.right], t)) await api.run(job.name);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  /**
   * Holds or releases a job by rewriting the whole configuration. It is read
   * fresh, since the list on screen carries live state that must not be saved
   * as settings.
   */
  const hold = async (job: Job) => {
    try {
      const config = await api.config();
      await api.writeConfig({
        ...config,
        jobs: config.jobs.map((j) => (j.name === job.name ? { ...j, disabled: !job.disabled } : j)),
      });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const duplicate = async (job: Job) => {
    try {
      await duplicateJob(job.name, t);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = (job: Job) => {
    Alert.alert(t("edit.removeJob"), t("edit.removeStakes", { name: job.name }), [
      { text: t("confirm.cancel"), style: "cancel" },
      {
        text: t("confirm.delete"),
        // Not "destructive": GlimStone paints no delete red, dialogs included.
        onPress: async () => {
          try {
            const config = await api.config();
            await api.writeConfig({
              ...config,
              jobs: config.jobs.filter((j) => j.name !== job.name),
            });
            await load();
          } catch (e) {
            setError((e as Error).message);
          }
        },
      },
    ]);
  };

  const shown = useMemo(() => {
    if (!jobs || !order) return jobs ?? [];
    const rank = byJobOrder(order);
    return [...jobs].sort((a, b) => rank(a.name, b.name));
  }, [jobs, order]);
  const names = shown.map((j) => j.name);

  const place = async (next: string[]) => {
    setOrder(next);
    try {
      await api.orderJobs(next);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
    setOrder(null);
  };
  const drag = useHoldToMove(names, (next) => void place(next));

  // TalkBack cannot carry a card, so it moves one place at a time.
  const step = (name: string, e: AccessibilityActionEvent) => {
    const next = stepJob(names, name, e.nativeEvent.actionName === "moveUp" ? -1 : 1);
    if (next.join("\n") === names.join("\n")) return;
    void place(next);
    AccessibilityInfo.announceForAccessibility(t("jobs.moved", { job: name, place: next.indexOf(name) + 1 }));
  };
  const moving = (name: string): Moving => ({
    onLongPress: (e) => drag.lift(name, e),
    onRelease: drag.release,
    accessibilityHint: t("jobs.holdToMove"),
    accessibilityActions: [
      { name: "moveUp", label: t("jobs.moveUp") },
      { name: "moveDown", label: t("jobs.moveDown") },
    ],
    onAccessibilityAction: (e) => step(name, e),
  });

  if (jobs === null) return <Empty title={t("jobs.historyLoading")} detail={error || undefined} />;

  /** Everything the job screen offers besides Run now, so nothing needs the job opened first. */
  const menuFor = (job: Job): CardEntry[] => {
    const places = sidePair(job.left, job.right, t);
    const holdRow: CardAction = job.disabled
      ? { label: t("jobs.resume"), glyph: "IconPlay", onPress: () => void hold(job) }
      : { label: t("jobs.pause"), glyph: "IconPause", onPress: () => void hold(job) };
    return [
      holdRow,
      ...jobMenu(
        t,
        places,
        {
          open: () => nav.navigate("JobDetail", { name: job.name }),
          edit: () => nav.navigate("JobEdit", { name: job.name }),
          duplicate: () => void duplicate(job),
          preview: () => nav.navigate("Plan", { name: job.name }),
          // The findings need room, which the job's own screen has.
          check: () => nav.navigate("JobDetail", { name: job.name, check: true }),
          dupes: () => nav.navigate("Dupes", { name: job.name, places }),
          trash: (side, place) => nav.navigate("Trash", { name: job.name, side, place }),
          remove: () => remove(job),
        },
        "card",
      ),
    ];
  };
  const findings = waiting.findings ?? [];
  const conflicted = waiting.conflicted ?? [];

  // Held jobs and drafts without both sides stay out. The requests go out
  // together, since the engine limits how many run at once itself.
  const running = jobs.filter((j) => j.running);
  const ready = jobs.filter((j) => !j.disabled && !j.running && j.left && j.right);
  const all = async (work: Promise<unknown>[]) => {
    await Promise.allSettled(work);
    await load();
  };
  const runAll = async () => all((await mayRunAll(ready, t)).map((j) => api.run(j.name)));
  const paused = !!engine.settings?.pauseAutomatic;
  const bar = jobsBar({
    ready: ready.length,
    running: running.length,
    paused,
    settingsLoaded: !!engine.settings,
  });
  const press: Record<BarButton["id"], () => void> = {
    automatic: () => void engine.update({ pauseAutomatic: !paused }),
    runAll: () => void runAll(),
    stopAll: () => void all(running.map((j) => api.stop(j.name))),
    add: () => nav.navigate("JobEdit", {}),
  };

  const view = shownJobView(pickedJobView, layout, listOffered(others.instances));
  const listed = view === "list";

  const renderJob = ({ item, index }: { item: Job; index: number }) => {
    const waits = {
      held: findings.some((f) => f.held && f.job === item.name),
      noted: findings.some((f) => !f.held && f.job === item.name),
      conflict: conflicted.includes(item.name),
      onConflict: () => nav.getParent()?.navigate("ConflictsTab"),
    };
    const common = {
      job: item,
      index,
      busy: busy === item.name,
      progress: progress[item.name],
      onOpen: () => nav.navigate("JobDetail", { name: item.name }),
      onAct: () => act(item),
      moving: moving(item.name),
      ...waits,
    };
    return (
      <Animated.View style={drag.style(item.name)}>
        {view === "list" ? (
          <ListPiece>
            <ListedRow {...common} menu={menuFor(item)} />
          </ListPiece>
        ) : view === "compact" ? (
          <JobRow {...common} onNote={() => nav.navigate("Anomalies", { job: item.name })} menu={menuFor(item)} />
        ) : (
          <JobCard
            {...common}
            finding={groupFindings(findings.filter((f) => f.job === item.name))[0]?.findings[0]}
            onFinding={() => nav.navigate("Anomalies", { job: item.name })}
            menu={menuFor(item)}
            // Either side can be the target; the right is the usual one.
            mark={markForSide(item.right, remotes) ?? markForSide(item.left, remotes)}
            leftMark={sideMark(item.left, remotes)}
            rightMark={sideMark(item.right, remotes)}
          />
        )}
      </Animated.View>
    );
  };

  // The list by instance's lines: this phone's jobs, then a section for each
  // instance that answers, the sections titled only once there are two.
  const away = (others.instances ?? []).filter((other) => other.state === "ok" && (other.jobs ?? []).length > 0);
  // Every row counts on through the palette, the other instances' after this phone's.
  let rank = shown.length;
  const lines: Line[] = [
    ...(away.length > 0 ? [{ key: "section:", kind: "section" as const, title: t("phone.thisPhone") }] : []),
    ...shown.map((job, index) => ({ key: job.name, kind: "local" as const, job, index })),
    ...away.flatMap((other) => [
      { key: `section:${other.id}`, kind: "section" as const, title: other.name || kindName(t, other.deployment) },
      ...(other.jobs ?? []).map((job) => ({
        key: `${other.id}/${job.name}`,
        kind: "remote" as const,
        job,
        instance: other,
        index: rank++,
      })),
    ]),
  ];

  const renderLine = ({ item }: { item: Line }) => {
    if (item.kind === "local") return renderJob({ item: item.job, index: item.index });
    if (item.kind === "section") {
      return (
        <ListPiece>
          <Text style={[styles.section, { color: p.text }]} accessibilityRole="header">
            {item.title}
          </Text>
        </ListPiece>
      );
    }
    return (
      <ListPiece>
        <RemoteRow instance={item.instance} job={item.job} index={item.index} onChanged={others.load} />
      </ListPiece>
    );
  };

  // Beside the side bar the schedule has a column of its own; on a phone it
  // is the line under the job's name.
  const heads: Head[] = wide
    ? [
        { id: "job", label: t("list.head.job"), grow: true },
        { id: "schedule", label: t("edit.schedule"), width: WIDE_SCHEDULE },
        { id: "last", label: t("list.head.lastRun"), width: WIDE_LAST },
      ]
    : [
        { id: "job", label: `${t("list.head.job")} · ${t("edit.schedule")}`, grow: true },
        { id: "last", label: t("list.head.lastRun"), width: LAST_COLUMN },
      ];
  const head = (
    <>
      <ListTop title={t("jobs.title")} hue={0} />
      <ListPiece>
        <ListHead page="jobs-list" heads={heads} endRoom={ROW_BUTTONS} />
      </ListPiece>
    </>
  );

  return (
    <Floating>
      {/* Takes the finger over from a card once it is lifted. */}
      <View style={styles.fill} {...drag.catcher}>
        <MoveScope cells={drag.cells}>
          <MovingList<Job | Line>
            style={{ backgroundColor: p.background }}
            data={listed ? lines : shown}
            keyExtractor={(item) => ("kind" in item ? item.key : item.name)}
            CellRendererComponent={MovingCell}
            scrollEnabled={drag.held === null}
            contentContainerStyle={[styles.list, view === "compact" && styles.compactList, listed && styles.listedList]}
            refreshControl={
              <RefreshControl
                refreshing={false}
                onRefresh={() => {
                  void load();
                  refresh();
                }}
                tintColor={accent}
              />
            }
            ListHeaderComponent={listed ? head : null}
            ListEmptyComponent={
              listed ? (
                <ListPiece>
                  <Empty nested glyph="IconSync" title={t("jobs.none")} />
                </ListPiece>
              ) : (
                <Empty glyph="IconSync" title={t("jobs.none")} />
              )
            }
            ListFooterComponent={
              <>
                {listed ? <ListEnd /> : null}
                {error ? <Caption>{error}</Caption> : null}
              </>
            }
            renderItem={({ item, index }) => ("kind" in item ? renderLine({ item }) : renderJob({ item, index }))}
          />
        </MoveScope>
      </View>
      <JobsBar buttons={bar} onPress={(id) => press[id]()} />
    </Floating>
  );
}

/**
 * The list's three actions side by side at the foot of the screen, equally
 * wide. Each word is measured at the buttons' type, so a long translation or
 * a large font turns the row into glyphs instead of cutting a word short.
 */
function JobsBar({ buttons, onPress }: { buttons: BarButton[]; onPress: (id: BarButton["id"]) => void }) {
  const { t } = useT();
  const { p, labels } = useTheme();
  const frame = useFrame();
  const column = useSideRoom();
  // Beside the side bar the row stands at the end of the page, as the web's
  // page actions do, in the same place as every other floating page action.
  const inset = floatingInset(frame);
  const side = frame.wide ? inset.end : column;
  const wide = frame.wide;
  const [room, setRoom] = useState(0);
  const [words, setWords] = useState<Record<string, number>>({});
  const fit = barFit(
    labels,
    buttons.map((b) => words[t(b.label)]),
    { room, gap: space.sm, pad: space.sm, glyph: GLYPH },
  );
  return (
    <View style={[styles.bar, { paddingHorizontal: side, paddingBottom: inset.bottom, backgroundColor: p.background }]}>
      <View
        style={styles.barMeasure}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {buttons.map((b) => {
          const word = t(b.label);
          return (
            <Text
              key={b.id}
              numberOfLines={1}
              style={styles.barWord}
              onLayout={(e) => {
                const width = Math.ceil(e.nativeEvent.layout.width);
                setWords((known) => (known[word] === width ? known : { ...known, [word]: width }));
              }}
            >
              {word}
            </Text>
          );
        })}
      </View>
      <View style={[styles.barRow, wide ? styles.barRowWide : null]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        {buttons.map((b) => (
          <View key={b.id} style={styles.barSlot}>
            <Button
              label={t(b.label)}
              spoken={t(b.spoken)}
              glyph={fit === "words" ? undefined : b.glyph}
              glyphOnly={fit === "glyphs"}
              tone={b.tone}
              disabled={b.disabled}
              wide={false}
              snug
              onPress={() => onPress(b.id)}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

function JobCard({
  job,
  index,
  progress,
  finding,
  onFinding,
  held,
  noted,
  conflict,
  onConflict,
  busy,
  onOpen,
  onAct,
  menu,
  mark,
  leftMark,
  rightMark,
  moving,
}: {
  job: Job;
  index: number;
  /** How far the run has got, while the job runs. */
  progress?: Progress;
  /** The loudest thing the engine found about this job, if anything. */
  finding?: Finding;
  onFinding: () => void;
  /** Whether a brake holds the job. */
  held: boolean;
  /** Whether a finding speaks of the job without holding it. */
  noted: boolean;
  /** Whether a conflict of the job waits for an answer. */
  conflict: boolean;
  onConflict: () => void;
  busy: boolean;
  onOpen: () => void;
  onAct: () => void;
  menu: CardEntry[];
  /** The target's logo, if the engine could name its product. */
  mark?: string;
  /** The mark in front of each side; see sideMark. */
  leftMark?: string;
  rightMark?: string;
  moving: Moving;
}) {
  const { t } = useT();
  const hue = useHue(index);
  const { p } = useTheme();
  const { wide } = useFrame();

  const joins = (
    <>
      {/* Paths wrap rather than truncate, since the cut part is what tells
          two similar jobs apart. */}
      <SideRow path={job.left} mark={leftMark} />
      <View
        style={styles.way}
        accessible
        accessibilityLabel={wayLabel(wayOf(job.direction), ...sidePair(job.left, job.right, t), t("direction.both"))}
      >
        <WayGlyph way={wayOf(job.direction)} color={p.textSub} flowing={job.running} />
      </View>
      <SideRow path={job.right} mark={rightMark} />
      {job.minAgeDays ? <Caption>{t("jobs.fact.minAge", { days: job.minAgeDays })}</Caption> : null}

      {/* What the engine found, as one line that leads to the Anomalies
          screen, which holds the files and the answers. */}
      {finding ? (
        <Press onPress={onFinding} accessibilityRole="button" style={styles.finding}>
          <Glyph name="IconAnomalies" color={p.textSub} />
          <Text style={[styles.findingText, { color: p.text }]} numberOfLines={2}>
            {`${t(`anomaly.kind.${finding.kind}`)}: ${shortLine(finding, t, sidePair(job.left, job.right, t))}`}
          </Text>
        </Press>
      ) : null}
    </>
  );

  const state = (
    <>
      <JobStatus
        job={job}
        held={held}
        noted={noted}
        conflict={conflict}
        onConflict={onConflict}
        onNote={onFinding}
        progress={progress}
        hue={hue}
      />
      {jobStatus(job, { held, conflict, notes: noted }) === "failed" ? <FailedBecause run={job.recent[0]!} job={job} lines={2} /> : null}
      {jobStatus(job, { held, conflict, notes: noted }) === "empty" ? <TakesNothing lines={3} /> : null}

      {/* The one action people come to the card for, quiet, since Add at the
          foot is the screen's one accent. A running job's button cancels the
          run; the hold and the rest are in More at the card's top. */}
      <View style={styles.actions}>
        <Button
          wide={false}
          label={job.running ? t("jobs.cancelRun") : t("jobs.runNow")}
          labelKey={job.running ? "jobs.cancelRun" : "jobs.runNow"}
          busy={busy}
          onPress={onAct}
        />
      </View>
    </>
  );

  return (
    <Card onPress={onOpen} hue={hue} {...moving}>
      <CardHead mark={mark} title={job.name}>
        <View style={styles.menuSlot}>
          <CardMenu items={menu} />
        </View>
      </CardHead>
      {/* Beside the side bar, as the web's card: what the job joins on the
          left, its status over its buttons on the right. */}
      {wide ? (
        <View style={styles.across}>
          <View style={styles.joins}>{joins}</View>
          <View style={styles.state}>{state}</View>
        </View>
      ) : (
        <>
          {joins}
          {state}
        </>
      )}
    </Card>
  );
}

/** What lets a card or a row be lifted and carried, or moved by TalkBack. */
type Moving = {
  onLongPress: (e: GestureResponderEvent) => void;
  onRelease: () => void;
  accessibilityHint: string;
  accessibilityActions: { name: string; label: string }[];
  onAccessibilityAction: (e: AccessibilityActionEvent) => void;
};

/**
 * One job on one row of the compact view, a card of its own: its name over
 * its status and last run, then Run now and More as glyphs, so the name keeps
 * the room. The hold is in More. A tap opens the job, as on the card.
 */
function JobRow({
  job,
  index,
  progress,
  held,
  noted,
  conflict,
  onConflict,
  onNote,
  busy,
  onOpen,
  onAct,
  menu,
  moving,
}: {
  job: Job;
  index: number;
  progress?: Progress;
  held: boolean;
  noted: boolean;
  conflict: boolean;
  onConflict: () => void;
  onNote: () => void;
  busy: boolean;
  onOpen: () => void;
  onAct: () => void;
  menu: CardEntry[];
  moving: Moving;
}) {
  const { t, lang } = useT();
  const { p } = useTheme();
  const { wide } = useFrame();
  const hue = useHue(index);
  const last = job.recent[0];
  const status = jobStatus(job, { held, conflict, notes: noted });
  // The status of a job that ran fine is already the time of that run.
  const quiet = status === "last";
  const name = (
    <>
      <Text style={[styles.rowName, { color: p.text }]} numberOfLines={1}>
        {job.name}
      </Text>
      {status === "failed" ? <FailedBecause run={last!} job={job} lines={1} /> : null}
      {status === "empty" ? <TakesNothing lines={1} /> : null}
    </>
  );
  const statusLine = (
    <JobStatus
      job={job}
      held={held}
      noted={noted}
      conflict={conflict}
      onConflict={onConflict}
      onNote={onNote}
      progress={progress}
      hue={hue}
    />
  );
  const lastRun = last && !quiet ? <Caption>{t("jobs.lastRun", { when: clock(last.Finished, lang) })}</Caption> : null;
  return (
    <Card onPress={onOpen} hue={hue} row style={styles.compact} {...moving}>
      {/* Beside the side bar the status and the last run take columns of
          their own, as on the web's compact row. */}
      {wide ? (
        <View style={styles.compactAcross}>
          <View style={styles.compactText}>{name}</View>
          <View style={styles.compactStatus}>{statusLine}</View>
          <View style={styles.compactLast}>{lastRun}</View>
        </View>
      ) : (
        <View style={styles.compactText}>
          {name}
          <View style={styles.compactLine}>
            {statusLine}
            {lastRun}
          </View>
        </View>
      )}
      <Button
        label={job.running ? t("jobs.cancelRun") : t("jobs.runNow")}
        labelKey={job.running ? "jobs.cancelRun" : "jobs.runNow"}
        glyphOnly
        wide={false}
        busy={busy}
        onPress={onAct}
      />
      <CardMenu items={menu} glyphOnly />
    </Card>
  );
}

/**
 * One job on one row of the list by instance: its status mark, its name over
 * its schedule, its last run, then Run now and More, both always in view. A
 * tap opens the job, as on the card.
 */
function ListedRow({
  job,
  index,
  held,
  noted,
  conflict,
  busy,
  onOpen,
  onAct,
  menu,
  moving,
}: {
  job: Job;
  index: number;
  held: boolean;
  noted: boolean;
  conflict: boolean;
  busy: boolean;
  onOpen: () => void;
  onAct: () => void;
  menu: CardEntry[];
  moving: Moving;
}) {
  const { t } = useT();
  return (
    <ListRowFrame
      job={job}
      index={index}
      status={jobStatus(job, { held, conflict, notes: noted })}
      onOpen={onOpen}
      moving={moving}
      action={
        <Button
          label={job.running ? t("jobs.cancelRun") : t("jobs.runNow")}
          labelKey={job.running ? "jobs.cancelRun" : "jobs.runNow"}
          glyphOnly
          snug
          wide={false}
          busy={busy}
          onPress={onAct}
        />
      }
      menu={<CardMenu items={menu} glyphOnly snug />}
    />
  );
}

/**
 * A job of another instance in the list by instance. It can be started or stopped
 * from here and is changed on the instance itself, so its More holds nothing
 * and the place stays free. Holds, conflicts and notes there are not seen here.
 */
function RemoteRow({ instance, job, index, onChanged }: { instance: OtherInstance; job: Job; index: number; onChanged: () => void }) {
  const { t } = useT();
  const { busy, said, press } = useRemoteRun(instance, job, onChanged);
  return (
    <>
      <ListRowFrame
        job={job}
        index={index}
        status={jobStatus(job, { held: false, conflict: false, notes: false })}
        action={
          <Button
            label={job.running ? t("jobs.cancelRun") : t("jobs.runNow")}
            labelKey={job.running ? "jobs.cancelRun" : "jobs.runNow"}
            glyphOnly
            snug
            wide={false}
            busy={busy}
            disabled={job.disabled && !job.running}
            onPress={() => void press()}
          />
        }
      />
      {said ? <Caption>{said.text}</Caption> : null}
    </>
  );
}

/** A row of the list by instance, which has no ground of its own and lights up under a finger. */
function ListRowFrame({
  job,
  index,
  status,
  onOpen,
  moving,
  action,
  menu,
}: {
  job: Job;
  index: number;
  status: JobStatus;
  onOpen?: () => void;
  moving?: Moving;
  action: ReactNode;
  menu?: ReactNode;
}) {
  const { t, lang } = useT();
  const { p, corners } = useTheme();
  const { wide } = useFrame();
  const hue = useHue(index);
  const last = job.recent[0];
  const schedule = describeCadence(readCadence(job.schedule, job.watch), t);
  const lastRun = last ? clock(last.Finished || last.Started, lang) : t("status.never");
  const said = status === "last" ? t("jobs.lastRun", { when: lastRun }) : t(MARK_WORD[status]);
  const { onRelease, ...lift } = moving ?? {};
  return (
    <Press
      onPress={onOpen}
      onPressOut={onRelease}
      {...lift}
      disabled={!onOpen}
      accessibilityRole={onOpen ? "button" : undefined}
      android_ripple={{ color: p.hover }}
      style={[styles.row, corners.control]}
    >
      <View style={styles.rowMain}>
        <StatusMark tone={markTone(status)} hue={hue} said={said} />
        <View style={styles.rowText}>
          <Text style={[styles.rowName, { color: p.text }]} numberOfLines={1}>
            {job.name}
          </Text>
          {wide ? null : (
            <Text style={[styles.rowSub, { color: p.textSub }]} numberOfLines={1}>
              {schedule}
            </Text>
          )}
        </View>
      </View>
      {wide ? (
        <Text style={[styles.rowSub, styles.cell, { width: WIDE_SCHEDULE, color: p.textSub }]} numberOfLines={1}>
          {schedule}
        </Text>
      ) : null}
      <Text style={[styles.rowSub, styles.cell, { width: wide ? WIDE_LAST : LAST_COLUMN, color: p.textSub }]} numberOfLines={2}>
        {lastRun}
      </Text>
      <View style={styles.rowButtons}>
        {action}
        {menu ?? <View style={styles.menuPlace} />}
      </View>
    </Press>
  );
}

/**
 * The small mark that says how a job stands, in GlimStone's state hues. A
 * running job's mark takes the job's own colour, as its bar does on the card.
 */
function StatusMark({ tone, hue, said }: { tone: MarkTone; hue: string; said: string }) {
  const { p } = useTheme();
  const colour: Record<MarkTone, string> = {
    ok: p.okSolid,
    accent: hue,
    warn: p.warnSolid,
    fail: p.failSolid,
    neutral: p.neutralSolid,
  };
  return <View accessible accessibilityLabel={said} style={[styles.dot, { backgroundColor: colour[tone] }]} />;
}

/**
 * The job's one status, by the web list's rule. Only a job with nothing waiting
 * gets the quiet green dot, so a held run, a waiting conflict, a note or a run
 * that skipped files is never rounded up to it.
 */
function JobStatus({
  job,
  held,
  noted,
  conflict,
  onConflict,
  onNote,
  progress,
  hue,
}: {
  job: Job;
  held: boolean;
  noted: boolean;
  conflict: boolean;
  onConflict: () => void;
  onNote: () => void;
  progress?: Progress;
  hue: string;
}) {
  const { t, lang } = useT();
  const { p } = useTheme();
  switch (jobStatus(job, { held, conflict, notes: noted })) {
    case "running":
      return (
        <View style={styles.status}>
          {job.queued ? <Badge label={t("status.queued")} /> : <Badge label={t("status.running")} tone="accent" />}
          <RunProgress job={job} at={progress} hue={hue} />
        </View>
      );
    case "held":
      return <Badge label={t("anomaly.heldBadge")} tone="warn" />;
    case "conflict":
      return (
        <Press onPress={onConflict} accessibilityRole="button" style={styles.statusPress}>
          <Badge label={t("status.conflict")} tone="warn" />
        </Press>
      );
    case "warned":
      // A run that skipped files is answered on the job's own screen, which
      // the card around the badge already opens.
      return noted ? (
        <Press onPress={onNote} accessibilityRole="button" style={styles.statusPress}>
          <Badge label={t("status.warned")} tone="warn" />
        </Press>
      ) : (
        <Badge label={t("status.warned")} tone="warn" />
      );
    case "empty":
      return <Badge label={t("status.empty")} tone="warn" />;
    case "away":
      return <Badge label={t("status.away")} />;
    case "failed":
      return <Badge label={t("status.failed")} tone="fail" />;
    case "paused":
      return <Badge label={t("status.paused")} />;
    case "stopped":
      return <Badge label={t("status.stopped")} />;
    case "never":
      return <Caption>{t("jobs.historyEmpty")}</Caption>;
    default:
      return (
        <View style={styles.quiet}>
          <View style={[styles.dot, { backgroundColor: p.okSolid }]} />
          <Caption>{t("jobs.lastRun", { when: clock(job.lastSuccess ?? job.recent[0]!.Finished, lang) })}</Caption>
        </View>
      );
  }
}

/**
 * Why the job's last run failed, cut short, since the job's own screen has it
 * whole. A target that did not answer is named.
 */
function FailedBecause({ run, job, lines }: { run: Run; job: Job; lines: number }) {
  const { t, lang } = useT();
  const { p } = useTheme();
  return (
    <Text style={[styles.failure, { color: p.failInk }]} numberOfLines={lines}>
      {unreachedLine(run, job.left, job.right, t) ?? failureLine(run.Err, run.Failure, t, lang)}
    </Text>
  );
}

/** Why the job takes no files, under its badge, as a failed job says why it failed. */
function TakesNothing({ lines }: { lines: number }) {
  const { t } = useT();
  const { p } = useTheme();
  return (
    <Text style={[styles.failure, { color: p.warnInk }]} numberOfLines={lines}>
      {t("status.emptyHint")}
    </Text>
  );
}

export function arrow(direction: string): string {
  if (direction === "toRight" || direction === "right") return "→";
  if (direction === "toLeft" || direction === "left") return "←";
  return "↔";
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  menuSlot: { marginStart: "auto" },
  // A compact row keeps the list's own gap rather than a card's room.
  compactList: { gap: space.sm },
  compact: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  compactText: { flex: 1, minWidth: 0, gap: space.xs },
  compactLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  compactAcross: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.lg },
  compactStatus: { width: 200, alignItems: "flex-start" },
  compactLast: { width: 180, alignItems: "flex-end" },
  // The list by instance's pieces join into one card.
  listedList: { gap: 0 },
  // The heads' gap between the columns, and a finger's height on the 4px grid.
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.xs },
  rowMain: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: space.sm },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowName: { fontSize: text.body, fontWeight: "600" },
  rowSub: { fontSize: text.subline, lineHeight: 16 },
  cell: { flexShrink: 0 },
  rowButtons: { width: ROW_BUTTONS, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space.xs },
  menuPlace: { width: 32 },
  section: { fontSize: text.section, fontWeight: "600", paddingTop: space.lg, paddingBottom: space.xs },
  across: { flexDirection: "row", alignItems: "center", gap: space.xl },
  joins: { flex: 1, minWidth: 0, gap: space.sm },
  state: { flexShrink: 0, maxWidth: "45%", alignItems: "flex-end", gap: space.sm },
  way: { flexDirection: "row", alignItems: "center", gap: space.sm },
  finding: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 },
  findingText: { flex: 1, fontSize: text.subline, lineHeight: 18 },
  failure: { fontSize: text.subline, lineHeight: 18 },
  // Room at the end so the bar at the foot does not cover the last card.
  list: { padding: space.lg, gap: space.md, paddingBottom: FAB_ROOM },
  status: { gap: space.sm, alignSelf: "stretch", alignItems: "flex-start" },
  // A touch target of its own, though the badge inside stays small.
  statusPress: { alignSelf: "flex-start", minHeight: TOUCH, justifyContent: "center" },
  quiet: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  // The action that goes ahead sits on the right.
  actions: { flexDirection: "row", justifyContent: "flex-end", marginTop: space.xs },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, paddingTop: space.sm },
  barRow: { flexDirection: "row", gap: space.sm },
  barRowWide: { alignSelf: "flex-end", width: 480 },
  barSlot: { flex: 1, minWidth: 0 },
  // Invisible copies of the words at the buttons' type, for their one-line widths.
  barMeasure: { position: "absolute", left: 0, top: 0, opacity: 0, alignItems: "flex-start" },
  barWord: { fontSize: text.body, fontWeight: "600" },
});
