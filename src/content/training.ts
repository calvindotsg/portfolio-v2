/**
 * THE WORDS OF THE TRAINING PAGES, one page for each year. The figures are all derived in
 * `src/lib/training-year.ts`; a `{name}` in a string is where one goes.
 *
 * KEEP THIS MODULE OUT OF THE `uno.config.ts` GRAPH, as `./races.ts` is not: nothing here is an icon,
 * and nothing in that graph needs a training word.
 */
export const TRAINING: {
    heading: string
    /** After the heading, for a screen reader and the page's title: every year page has the same h1. */
    heading_year: string
    /**
     * What a search result and a link preview say, one sentence for each page. `/training/` has its own,
     * because this year has a second address. No figure and no year stands in one: a preview is kept for
     * months, and the page's title names the year.
     */
    description_now: string
    description: string
    description_no_race: string
    sports: Record<"ride" | "run" | "swim", string>
    /** In place of the sports, for a year with no session, goal or race: "A year of my training, week by week." */
    sports_none: string
    unit: string
    /** The three sports, in the order every page prints them. */
    lanes: Record<"ride" | "run" | "swim", string>
    year_nav: string
    nav_this_year: string
    nav_booked: string
    /** The heading over the totals: a year under way, one still to come, and one that is over. */
    totals_now: string
    totals_ahead: string
    totals_past: string
    none: string
    none_in: string
    /** Under a goal's bar with nothing done yet. */
    goal_line: string
    /** A goal missed by a year that is over. The met and passed lines are below. */
    under_goal: string
    to_goal: string
    past_goal: string
    met_goal: string
    /** Every `past_*` line stands beside "Past years" and says how this year compares with the last. */
    past_label: string
    past_none: string
    past_ended: string
    past_stands: string
    past_more: string
    past_less: string
    /** A year under way is held against the same day a year before, never against the whole of it. */
    past_ahead: string
    past_behind: string
    past_by: string
    past_of: string
    past_list: string
    goal_label: string
    week_link: string
    week_nothing: string
    week_of: string
    span: string
    next_event: string
    sport_switch: string
    months_heading: string
    /** What a sport's button says under its name: on a phone the other sports' events are out of sight. */
    events_none: string
    events_one: string
    events_many: string
    scale: string
    /** Goes on where more than one sport is drawn, which a phone never does. */
    scale_each: string
    striped: string
    full_bar: string
    event_part: string
    ahead_label: string
    /** A week names its event, with a word before it only where there is something to add. */
    tag_state: string
    tag_under_way: string
    patch_label: string
    /** After the state word, where the organiser published a time: "Finished in 4:54:52". */
    finished_in: string
    /** THE ROW THAT OPENS A CARD STARTS WITH A VERB and names what it holds, of these. */
    more_open: string
    more_result: string
    more_close: string
    more_speed: string
    more_pace: string
    more_days: string
    more_parts: string
    /** What the row says once it is open, and the one at the foot of an opened card on a phone. */
    close_row: string
    elapsed: string
    results: string
    strava: string
    show_days: string
    show_parts: string
    day: string
    day_date: string
    part: string
    day_part: string
    rest_day: string
    cancelled_day: string
    stop_after: string
    pace_name: string
    pace_say: string
    pace_wait: string
    pace_wait_note: string
    pace_wait_bar: string
    halves: string
    average_pace: string
    speed_name: string
    /** The heading a reader sees: short enough for one line on a phone. The average under the bars names the clock. */
    speed_caption: string
    speed_say: string
    average_speed: string
    extremes: string
    stop_word: string
    stop_list: string
    stop_say: string
    rest_word: string
    rest_say: string
    cancelled_word: string
    cancelled_say: string
    /** What the strip's script adds: it says the strip can be used only where the script made it so. */
    scrub_hint: string
    /** A bar's reading as a screen reader says it on the slider: the printed one, with no abbreviation. */
    spoken_pace: string
    spoken_km: string
    spoken_kms: string
    spoken_speed: string
} = {
    heading: "My training",
    heading_year: ", {year}",
    description_now: "My training this year, week by week: my {sports}, how far my goals are, and my races.",
    description: "Training for {races}: my {sports}, week by week, race by race.",
    description_no_race: "A year of my {sports}, week by week, with how far I went.",
    sports: {ride: "rides", run: "runs", swim: "swims"},
    sports_none: "training",
    unit: "km",
    lanes: {ride: "Ride", run: "Run", swim: "Swim"},
    year_nav: "Year",
    nav_this_year: "this year",
    nav_booked: "booked",
    totals_now: "{year} so far",
    totals_ahead: "{year} goals",
    totals_past: "{year} in all",
    none: "none",
    none_in: "none in {year}",
    goal_line: "goal {goal} {unit}",
    to_goal: "{km} {unit} to the {goal} {unit} goal",
    past_goal: "{km} {unit} past the {goal} {unit} goal",
    met_goal: "{goal} {unit} goal met",
    under_goal: "{km} {unit} under the {goal} {unit} goal",
    past_label: "Past years",
    past_none: "{year}: none",
    past_ended: "{year} ended at {km}",
    past_stands: "{year} stands at {km}",
    past_more: "{km} more than in {year}",
    past_less: "{km} less than in {year}",
    past_ahead: "{km} ahead of {year}",
    past_behind: "{km} behind {year}",
    past_by: "{year}, by {day}",
    past_of: "{km} of {goal}",
    past_list: "{sport}, earlier years, with the goal where there was one",
    goal_label: "goal",
    week_link: "This week",
    week_nothing: "nothing yet",
    week_of: "{week} of {year}",
    span: "{from} to {to}",
    next_event: "Next event · {when}",
    sport_switch: "Sport",
    months_heading: "Month by month",
    events_none: "no events",
    events_one: "1 event",
    events_many: "{n} events",
    scale: "Months and weeks share one scale",
    scale_each: "; {sports} each have their own",
    striped: "striped: an event I finished",
    full_bar: "full bar: {month}, {km}",
    event_part: "{km} of it the event",
    ahead_label: "Ahead",
    tag_state: "{state}: {event}",
    tag_under_way: "Under way",
    patch_label: "{event}, {distance}, {country}, {sport}",
    finished_in: "in {time}",
    more_open: "See {parts}",
    more_result: "the result",
    more_close: "another photo",
    more_speed: "speed",
    more_pace: "pace",
    more_days: "days",
    more_parts: "parts",
    close_row: "Close",
    elapsed: "elapsed",
    results: "Results",
    strava: "Strava",
    show_days: "Show each day, with its Strava link",
    show_parts: "Show each part, with its Strava link",
    day: "Day {n}",
    day_date: "Day {n} · {date}",
    part: "Part {n}",
    day_part: "Day {n}, part {m}",
    rest_day: "rest day",
    cancelled_day: "cancelled by the organiser",
    stop_after: "Stop after part {n}",
    pace_name: "Pace per km",
    pace_say: "Pace per km: {list}",
    pace_wait: "Pace per km, elapsed; km 1 includes the wait at the start: {list}",
    pace_wait_note: "Km 1, {pace}, includes the start wait",
    pace_wait_bar: "{bar}, with the wait at the start",
    halves: "1st half {first} · 2nd half {second}",
    average_pace: "Average elapsed {pace} /km",
    speed_name: "Moving speed per {n} km",
    speed_caption: "Speed per {n} km, km/h",
    speed_say: "Speed while moving, km/h, per {n} km. {list}",
    average_speed: "Average moving {speed} km/h",
    extremes: "Slowest {slow} · fastest {fast}",
    stop_word: "Stop",
    stop_list: "stopped for {time}",
    stop_say: "Stopped between the two recordings, {time}",
    rest_word: "Rest",
    rest_say: "Rest day, {date}",
    cancelled_word: "Cancelled",
    cancelled_say: "Cancelled by the organiser, {date}",
    scrub_hint: "Slide to read",
    spoken_pace: "kilometre {n}, {time} per kilometre",
    spoken_km: "kilometre {a}",
    spoken_kms: "kilometres {a} to {b}",
    spoken_speed: "{speed} kilometres an hour",
}
