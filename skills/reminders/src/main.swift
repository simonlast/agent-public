import Foundation
import EventKit

enum AppError: Error, CustomStringConvertible {
  case message(String)

  var description: String {
    switch self {
    case .message(let text): return text
    }
  }
}

struct ListItem: Codable {
  let list_id: String
  let list_name: String
}

struct ReminderItem: Codable, Equatable {
  let reminder_id: String
  let list_id: String
  let list_name: String
  let title: String
  let notes: String?
  let due_at: String?
  let completed: Bool
  let completion_at: String?
  let created_at: String?
  let updated_at: String?
  let rrule: String?
}

struct ListResponse<T: Codable>: Codable {
  let items: [T]
  let next_cursor: String
}

struct DeleteResponse: Codable {
  let deleted: Bool
  let reminder_id: String
}

struct WatchState: Codable {
  var reminders: [String: ReminderItem]
  var due_fired: [String: String]
  var watch_scope: String?
  var due_replay_primed: Bool?
}

let isoFormatter: ISO8601DateFormatter = {
  let f = ISO8601DateFormatter()
  f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
  return f
}()

func parseISODate(_ input: String) -> Date? {
  if let d = isoFormatter.date(from: input) { return d }
  let fallback = ISO8601DateFormatter()
  fallback.formatOptions = [.withInternetDateTime]
  return fallback.date(from: input)
}

func toISO(_ date: Date?) -> String? {
  guard let date else { return nil }
  return isoFormatter.string(from: date)
}

func encodeCursor(_ offset: Int) -> String {
  let raw = String(offset)
  return Data(raw.utf8).base64EncodedString()
}

func decodeCursor(_ cursor: String?) -> Int {
  guard let cursor, !cursor.isEmpty,
        let data = Data(base64Encoded: cursor),
        let raw = String(data: data, encoding: .utf8),
        let offset = Int(raw), offset >= 0 else {
    return 0
  }
  return offset
}

func escapeXML(_ text: String) -> String {
  text
    .replacingOccurrences(of: "&", with: "&amp;")
    .replacingOccurrences(of: "\"", with: "&quot;")
    .replacingOccurrences(of: "'", with: "&apos;")
    .replacingOccurrences(of: "<", with: "&lt;")
    .replacingOccurrences(of: ">", with: "&gt;")
}

func parseArgs(_ argv: [String]) -> [String: String] {
  var out: [String: String] = [:]
  var idx = 0
  while idx < argv.count {
    let key = argv[idx]
    if key.hasPrefix("--") {
      if idx + 1 < argv.count && !argv[idx + 1].hasPrefix("--") {
        out[key] = argv[idx + 1]
        idx += 2
      } else {
        out[key] = "true"
        idx += 1
      }
    } else {
      idx += 1
    }
  }
  return out
}

func parseBool(_ value: String?) -> Bool? {
  guard let value else { return nil }
  switch value.lowercased() {
  case "true", "1", "yes": return true
  case "false", "0", "no": return false
  case "": return nil
  default: return nil
  }
}

func defaultListName() -> String? {
  let value = ProcessInfo.processInfo.environment["REMINDERS_DEFAULT_LIST"]?.trimmingCharacters(in: .whitespacesAndNewlines)
  return (value?.isEmpty == false) ? value : nil
}

func watchListName() -> String? {
  let value = ProcessInfo.processInfo.environment["REMINDERS_WATCH_LIST"]?.trimmingCharacters(in: .whitespacesAndNewlines)
  return (value?.isEmpty == false) ? value : nil
}

func required(_ args: [String: String], _ key: String) throws -> String {
  guard let value = args[key], !value.isEmpty else {
    throw AppError.message("missing required argument: \(key)")
  }
  return value
}

func requestAccess(_ store: EKEventStore) throws {
  let current = EKEventStore.authorizationStatus(for: .reminder)
  if #available(macOS 14.0, *) {
    if current == .fullAccess || current == .writeOnly { return }
  } else if current == .authorized {
    return
  }

  if current != .notDetermined {
    throw AppError.message("reminders access denied/restricted; grant access in System Settings > Privacy & Security > Reminders")
  }

  var granted = false
  var deniedError: Error?
  var done = false

  if #available(macOS 14.0, *) {
    store.requestFullAccessToReminders { ok, err in
      granted = ok
      deniedError = err
      done = true
    }
  } else {
    store.requestAccess(to: .reminder) { ok, err in
      granted = ok
      deniedError = err
      done = true
    }
  }

  let deadline = Date().addingTimeInterval(10)
  while !done && Date() < deadline {
    RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.05))
  }

  if !done {
    throw AppError.message("timed out requesting reminders access; run once in an interactive desktop session and allow the permission prompt")
  }

  if let deniedError { throw deniedError }
  if !granted { throw AppError.message("reminders access not granted") }
}

func fetchReminders(_ store: EKEventStore, calendars: [EKCalendar]?) throws -> [EKReminder] {
  var result: [EKReminder] = []
  var done = false
  let predicate = store.predicateForReminders(in: calendars)
  store.fetchReminders(matching: predicate) { reminders in
    result = reminders ?? []
    done = true
  }
  while !done {
    RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.05))
  }
  return result
}

func findList(_ store: EKEventStore, value: String) -> EKCalendar? {
  let lists = store.calendars(for: .reminder)
  return lists.first(where: { $0.calendarIdentifier == value })
    ?? lists.first(where: { $0.title.caseInsensitiveCompare(value) == .orderedSame })
}

func dueDate(_ reminder: EKReminder) -> Date? {
  guard let comps = reminder.dueDateComponents else { return nil }
  return Calendar.current.date(from: comps)
}

func makeDueComponents(_ date: Date) -> DateComponents {
  var calendar = Calendar.current
  calendar.timeZone = TimeZone.current
  return calendar.dateComponents([.year, .month, .day, .hour, .minute, .second, .timeZone], from: date)
}

func weekdayFromByDay(_ value: String) -> EKWeekday? {
  switch value.uppercased() {
  case "SU": return .sunday
  case "MO": return .monday
  case "TU": return .tuesday
  case "WE": return .wednesday
  case "TH": return .thursday
  case "FR": return .friday
  case "SA": return .saturday
  default: return nil
  }
}

func byDayFromWeekday(_ weekday: EKWeekday) -> String {
  switch weekday {
  case .sunday: return "SU"
  case .monday: return "MO"
  case .tuesday: return "TU"
  case .wednesday: return "WE"
  case .thursday: return "TH"
  case .friday: return "FR"
  case .saturday: return "SA"
  @unknown default: return "MO"
  }
}

func parseRRule(_ raw: String?) throws -> EKRecurrenceRule? {
  guard let raw, !raw.isEmpty else { return nil }
  var parts: [String: String] = [:]
  for piece in raw.split(separator: ";") {
    let pair = piece.split(separator: "=", maxSplits: 1).map(String.init)
    if pair.count == 2 { parts[pair[0].uppercased()] = pair[1] }
  }

  guard let freqRaw = parts["FREQ"]?.uppercased() else {
    throw AppError.message("RRULE missing FREQ")
  }

  let frequency: EKRecurrenceFrequency
  switch freqRaw {
  case "DAILY": frequency = .daily
  case "WEEKLY": frequency = .weekly
  case "MONTHLY": frequency = .monthly
  case "YEARLY": frequency = .yearly
  default: throw AppError.message("unsupported RRULE FREQ: \(freqRaw)")
  }

  let interval = Int(parts["INTERVAL"] ?? "1") ?? 1
  var daysOfWeek: [EKRecurrenceDayOfWeek]?
  if let byday = parts["BYDAY"], !byday.isEmpty {
    daysOfWeek = byday
      .split(separator: ",")
      .compactMap { weekdayFromByDay(String($0)) }
      .map { EKRecurrenceDayOfWeek($0) }
  }

  var daysOfMonth: [NSNumber]?
  if let bymonthday = parts["BYMONTHDAY"], !bymonthday.isEmpty {
    let vals = bymonthday.split(separator: ",").compactMap { Int($0) }
    if !vals.isEmpty { daysOfMonth = vals.map(NSNumber.init) }
  }

  return EKRecurrenceRule(
    recurrenceWith: frequency,
    interval: interval,
    daysOfTheWeek: daysOfWeek,
    daysOfTheMonth: daysOfMonth,
    monthsOfTheYear: nil,
    weeksOfTheYear: nil,
    daysOfTheYear: nil,
    setPositions: nil,
    end: nil
  )
}

func recurrenceToRRule(_ reminder: EKReminder) -> String? {
  guard let rule = reminder.recurrenceRules?.first else { return nil }
  var parts: [String] = []
  switch rule.frequency {
  case .daily: parts.append("FREQ=DAILY")
  case .weekly: parts.append("FREQ=WEEKLY")
  case .monthly: parts.append("FREQ=MONTHLY")
  case .yearly: parts.append("FREQ=YEARLY")
  @unknown default: parts.append("FREQ=DAILY")
  }
  parts.append("INTERVAL=\(rule.interval)")

  if let dows = rule.daysOfTheWeek, !dows.isEmpty {
    let val = dows.map { byDayFromWeekday($0.dayOfTheWeek) }.joined(separator: ",")
    parts.append("BYDAY=\(val)")
  }

  if let dom = rule.daysOfTheMonth, !dom.isEmpty {
    let val = dom.map { "\($0.intValue)" }.joined(separator: ",")
    parts.append("BYMONTHDAY=\(val)")
  }

  return parts.joined(separator: ";")
}

func toReminderItem(_ reminder: EKReminder) -> ReminderItem {
  ReminderItem(
    reminder_id: reminder.calendarItemIdentifier,
    list_id: reminder.calendar.calendarIdentifier,
    list_name: reminder.calendar.title,
    title: reminder.title,
    notes: reminder.notes,
    due_at: toISO(dueDate(reminder)),
    completed: reminder.isCompleted,
    completion_at: toISO(reminder.completionDate),
    created_at: toISO(reminder.creationDate),
    updated_at: toISO(reminder.lastModifiedDate),
    rrule: recurrenceToRRule(reminder)
  )
}

func reminderSortKey(_ item: ReminderItem) -> (Int, String, String, String) {
  let nullRank = item.due_at == nil ? 1 : 0
  return (nullRank, item.due_at ?? "", item.created_at ?? "", item.reminder_id)
}

func printJSON<T: Encodable>(_ value: T) throws {
  let encoder = JSONEncoder()
  encoder.outputFormatting = [.sortedKeys, .prettyPrinted]
  let data = try encoder.encode(value)
  if let text = String(data: data, encoding: .utf8) {
    print(text)
  }
}

func shellQuote(_ value: String) -> String {
  "'" + value.replacingOccurrences(of: "'", with: "'\\''") + "'"
}

@discardableResult
func sendToManager(_ xml: String) -> Bool {
  let defaultCodexDir = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
    .appendingPathComponent("../codex")
    .standardizedFileURL
    .path
  let codexDir = ProcessInfo.processInfo.environment["CODEX_MANAGER_DIR"] ?? defaultCodexDir
  let proc = Process()
  proc.executableURL = URL(fileURLWithPath: "/bin/bash")
  proc.arguments = ["-lc", "cd \(shellQuote(codexDir)) && npm run --silent appctl -- send-to-manager --message \(shellQuote(xml)) >/dev/null 2>&1"]
  do {
    try proc.run()
    proc.waitUntilExit()
    return proc.terminationStatus == 0
  } catch {
    return false
  }
}

func loadState(_ path: String) -> WatchState {
  guard let data = try? Data(contentsOf: URL(fileURLWithPath: path)) else {
    return WatchState(reminders: [:], due_fired: [:], watch_scope: nil, due_replay_primed: nil)
  }
  return (try? JSONDecoder().decode(WatchState.self, from: data)) ?? WatchState(reminders: [:], due_fired: [:], watch_scope: nil, due_replay_primed: nil)
}

func saveState(_ state: WatchState, path: String) {
  do {
    let data = try JSONEncoder().encode(state)
    try FileManager.default.createDirectory(
      atPath: (path as NSString).deletingLastPathComponent,
      withIntermediateDirectories: true,
      attributes: nil
    )
    try data.write(to: URL(fileURLWithPath: path), options: .atomic)
  } catch {
    fputs("[reminders] failed to save state: \(error)\n", stderr)
  }
}

func eventXML(type: String, item: ReminderItem) -> String {
  let due = item.due_at ?? ""
  let updated = item.updated_at ?? ""
  return "<reminder_payload><reminder_event type=\"\(escapeXML(type))\" reminder_id=\"\(escapeXML(item.reminder_id))\" list_id=\"\(escapeXML(item.list_id))\" list_name=\"\(escapeXML(item.list_name))\" title=\"\(escapeXML(item.title))\" due_at=\"\(escapeXML(due))\" completed=\"\(item.completed ? "true" : "false")\" updated_at=\"\(escapeXML(updated))\" />\(item.notes.map { "<reminder_notes reminder_id=\"\(escapeXML(item.reminder_id))\">\(escapeXML($0))</reminder_notes>" } ?? "")</reminder_payload>"
}

func dueXML(item: ReminderItem, overdueBySec: Int) -> String {
  let due = item.due_at ?? ""
  return "<reminder_payload><reminder_due reminder_id=\"\(escapeXML(item.reminder_id))\" list_id=\"\(escapeXML(item.list_id))\" list_name=\"\(escapeXML(item.list_name))\" title=\"\(escapeXML(item.title))\" due_at=\"\(escapeXML(due))\" overdue_by_sec=\"\(overdueBySec)\" /></reminder_payload>"
}

func pruneDueFired(_ dueFired: [String: String], currentMap: [String: ReminderItem]) -> [String: String] {
  var kept: [String: String] = [:]
  let now = Date()
  for (id, item) in currentMap {
    guard !item.completed, let dueAt = item.due_at else { continue }
    guard let dueDate = parseISODate(dueAt), dueDate <= now else { continue }
    let key = "\(id)|\(dueAt)"
    if let firedAt = dueFired[key],
       let firedDate = parseISODate(firedAt),
       firedDate >= dueDate {
      kept[key] = firedAt
    }
  }
  return kept
}

func runWatch(store: EKEventStore, args: [String: String]) throws {
  let pollSec = Int(args["--poll-sec"] ?? "10") ?? 10
  let statePath = args["--state-file"] ?? FileManager.default.currentDirectoryPath + "/state/watch-state.json"
  let forward = parseBool(args["--forward"]) ?? true
  let listValue = args["--list"] ?? watchListName()
  let watchCalendars: [EKCalendar]? = try {
    guard let listValue, !listValue.isEmpty else { return nil }
    guard let list = findList(store, value: listValue) else {
      throw AppError.message("watch list not found: \(listValue)")
    }
    return [list]
  }()

  var state = loadState(statePath)
  var baselinePrimed = !state.reminders.isEmpty
  var dueReplayPrimed = state.due_replay_primed ?? !(state.reminders.isEmpty == false && state.due_fired.isEmpty)
  let watchScope = listValue ?? "all"
  if state.watch_scope != watchScope {
    state = WatchState(reminders: [:], due_fired: [:], watch_scope: watchScope, due_replay_primed: nil)
    saveState(state, path: statePath)
  }
  print("[reminders] watch started pollSec=\(pollSec) state=\(statePath) forward=\(forward) list=\(watchScope)")

  while true {
    autoreleasepool {
      do {
        let reminders = try fetchReminders(store, calendars: watchCalendars)
        var currentMap: [String: ReminderItem] = [:]
        for reminder in reminders {
          let item = toReminderItem(reminder)
          currentMap[item.reminder_id] = item
        }

        if !baselinePrimed {
          // Prime local state on first run to avoid flooding manager with historical
          // "created" events for existing reminders.
          state.reminders = currentMap
          state.watch_scope = watchScope
          let now = Date()
          for (_, item) in currentMap {
            if let dueAt = item.due_at,
               let dueDate = parseISODate(dueAt),
               !item.completed,
               dueDate <= now {
              state.due_fired["\(item.reminder_id)|\(dueAt)"] = toISO(now) ?? ""
            }
          }
          state.due_fired = pruneDueFired(state.due_fired, currentMap: currentMap)
          state.watch_scope = watchScope
          state.due_replay_primed = true
          saveState(state, path: statePath)
          baselinePrimed = true
          dueReplayPrimed = true
          print("[reminders] baseline primed with \(currentMap.count) reminders")
          Thread.sleep(forTimeInterval: TimeInterval(max(pollSec, 1)))
          return
        }

        if !dueReplayPrimed {
          // Older state files can contain reminder snapshots without due_fired keys.
          // Seed due_fired once to avoid replaying a large historical overdue backlog.
          let now = Date()
          var seeded = 0
          for (_, item) in currentMap {
            if let dueAt = item.due_at,
               let dueDate = parseISODate(dueAt),
               !item.completed,
               dueDate <= now {
              state.due_fired["\(item.reminder_id)|\(dueAt)"] = toISO(now) ?? ""
              seeded += 1
            }
          }
          state.due_fired = pruneDueFired(state.due_fired, currentMap: currentMap)
          state.due_replay_primed = true
          saveState(state, path: statePath)
          dueReplayPrimed = true
          print("[reminders] due replay primed with \(seeded) overdue reminders")
        }

        let prev = state.reminders
        let now = Date()
        var dueEventsThisPoll = 0
        let maxDueEventsPerPoll = 100

        for (id, item) in currentMap {
          if let old = prev[id] {
            if old.completed == false && item.completed == true {
              let xml = eventXML(type: "completed", item: item)
              if forward { _ = sendToManager(xml) }
              print("[reminders] event completed id=\(id)")
            } else if old != item {
              let xml = eventXML(type: "updated", item: item)
              if forward { _ = sendToManager(xml) }
              print("[reminders] event updated id=\(id)")
            }
          } else {
            let xml = eventXML(type: "created", item: item)
            if forward { _ = sendToManager(xml) }
            print("[reminders] event created id=\(id)")
          }

          if let dueAt = item.due_at,
             let dueDate = parseISODate(dueAt),
             !item.completed,
             dueDate <= now {
            let dueKey = "\(id)|\(dueAt)"
            if state.due_fired[dueKey] == nil && dueEventsThisPoll < maxDueEventsPerPoll {
              let overdue = Int(now.timeIntervalSince(dueDate))
              let xml = dueXML(item: item, overdueBySec: overdue)
              if forward { _ = sendToManager(xml) }
              state.due_fired[dueKey] = toISO(now) ?? ""
              dueEventsThisPoll += 1
              print("[reminders] event due id=\(id)")
            }
          }
        }

        for (id, old) in prev where currentMap[id] == nil {
          let xml = eventXML(type: "deleted", item: old)
          if forward { _ = sendToManager(xml) }
          print("[reminders] event deleted id=\(id)")
        }

        state.reminders = currentMap
        state.watch_scope = watchScope
        state.due_replay_primed = true
        state.due_fired = pruneDueFired(state.due_fired, currentMap: currentMap)
        saveState(state, path: statePath)
      } catch {
        fputs("[reminders] watch loop error: \(error)\n", stderr)
      }
    }

    Thread.sleep(forTimeInterval: TimeInterval(max(pollSec, 1)))
  }
}

func run() throws {
  let argv = CommandLine.arguments
  guard argv.count >= 2 else {
    throw AppError.message("usage: reminders <lists|list|create|update|delete|watch> ...")
  }

  let command = argv[1]
  let args = parseArgs(Array(argv.dropFirst(2)))

  let store = EKEventStore()
  try requestAccess(store)

  switch command {
  case "lists":
    let limit = max(1, Int(args["--limit"] ?? "25") ?? 25)
    let offset = decodeCursor(args["--cursor"])
    let lists = store.calendars(for: .reminder)
      .map { ListItem(list_id: $0.calendarIdentifier, list_name: $0.title) }
      .sorted { ($0.list_name, $0.list_id) < ($1.list_name, $1.list_id) }

    let slice = Array(lists.dropFirst(offset).prefix(limit))
    let next = offset + slice.count
    try printJSON(ListResponse(items: slice, next_cursor: next < lists.count ? encodeCursor(next) : ""))

  case "list":
    let listValue = try required(args, "--list")
    let includeCompleted = parseBool(args["--include-completed"]) ?? false
    let limit = max(1, Int(args["--limit"] ?? "25") ?? 25)
    let offset = decodeCursor(args["--cursor"])

    guard let list = findList(store, value: listValue) else {
      throw AppError.message("list not found: \(listValue)")
    }

    let reminders = try fetchReminders(store, calendars: [list]).map(toReminderItem)
    let filtered = reminders
      .filter { includeCompleted || !$0.completed }
      .sorted { reminderSortKey($0) < reminderSortKey($1) }

    let slice = Array(filtered.dropFirst(offset).prefix(limit))
    let next = offset + slice.count
    try printJSON(ListResponse(items: slice, next_cursor: next < filtered.count ? encodeCursor(next) : ""))

  case "create":
    let listValue = args["--list"] ?? defaultListName() ?? ""
    if listValue.isEmpty {
      throw AppError.message("create requires --list or REMINDERS_DEFAULT_LIST")
    }
    let title = try required(args, "--title")
    let notes = args["--notes"]
    let due = args["--due"]
    let rrule = args["--rrule"]

    guard let list = findList(store, value: listValue) else {
      throw AppError.message("list not found: \(listValue)")
    }

    let reminder = EKReminder(eventStore: store)
    reminder.calendar = list
    reminder.title = title
    if let notes, !notes.isEmpty { reminder.notes = notes }
    if let due, !due.isEmpty {
      guard let dueDate = parseISODate(due) else { throw AppError.message("invalid --due ISO8601") }
      reminder.dueDateComponents = makeDueComponents(dueDate)
    }
    if let rule = try parseRRule(rrule) { reminder.recurrenceRules = [rule] }

    try store.save(reminder, commit: true)
    try printJSON(toReminderItem(reminder))

  case "update":
    let id = try required(args, "--id")
    guard let reminder = store.calendarItem(withIdentifier: id) as? EKReminder else {
      throw AppError.message("reminder not found: \(id)")
    }

    if let title = args["--title"], !title.isEmpty { reminder.title = title }

    let clearNotes = parseBool(args["--clear-notes"]) ?? false
    if clearNotes {
      reminder.notes = nil
    } else if let notes = args["--notes"], !notes.isEmpty {
      reminder.notes = notes
    }

    let clearDue = parseBool(args["--clear-due"]) ?? false
    if clearDue {
      reminder.dueDateComponents = nil
    } else if let due = args["--due"], !due.isEmpty {
      guard let dueDate = parseISODate(due) else { throw AppError.message("invalid --due ISO8601") }
      reminder.dueDateComponents = makeDueComponents(dueDate)
    }

    let clearRRule = parseBool(args["--clear-rrule"]) ?? false
    if clearRRule {
      reminder.recurrenceRules = nil
    } else if let rrule = args["--rrule"], !rrule.isEmpty {
      let rule = try parseRRule(rrule)
      reminder.recurrenceRules = rule == nil ? nil : [rule!]
    }

    if let completedArg = args["--completed"], let completed = parseBool(completedArg) {
      reminder.isCompleted = completed
      reminder.completionDate = completed ? Date() : nil
    }

    try store.save(reminder, commit: true)
    try printJSON(toReminderItem(reminder))

  case "delete":
    let id = try required(args, "--id")
    guard let reminder = store.calendarItem(withIdentifier: id) as? EKReminder else {
      throw AppError.message("reminder not found: \(id)")
    }
    try store.remove(reminder, commit: true)
    try printJSON(DeleteResponse(deleted: true, reminder_id: id))

  case "watch":
    try runWatch(store: store, args: args)

  default:
    throw AppError.message("unknown command: \(command)")
  }
}

do {
  try run()
} catch {
  fputs("error: \(error)\n", stderr)
  exit(1)
}
