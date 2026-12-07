import { SectionContent } from "../site/SectionContent";
import m, { Vnode } from "mithril";
import { Lang } from "../singletons/Lang";
import { Questionnaire } from "../data/study/Questionnaire";
import calendarSvg from "../../imgs/icons/calendar.svg?raw"
import schedulesSvg from "../../imgs/icons/schedules.svg?raw"
import eventsSvg from "../../imgs/icons/events.svg?raw"
import warnSvg from "../../imgs/icons/warn.svg?raw";
import { ActionTrigger } from "../data/study/ActionTrigger";
import { EventTrigger } from "../data/study/EventTrigger";
import { Schedule } from "../data/study/Schedule";
import { DashRow } from "../components/DashRow";
import { DashElement } from "../components/DashElement";
import { DropdownMenu } from "../components/DropdownMenu";
import { BindObservable, ConstrainedNumberTransformer, DateTransformer, TimeTransformer } from "../components/BindObservable";
import { NotCompatibleIcon } from "../components/NotCompatibleIcon";
import { BtnCollection } from "../components/BtnCollection";
import { TabBar } from "../components/TabBar";
import { BtnAdd, BtnCopy, BtnCustom, BtnOk, BtnTrash } from "../components/Buttons";
import { getMidnightMillis, timeStampToTimeString } from "../constants/methods";
import { SectionData } from "../site/SectionData";
import { CodeEditor } from "../components/CodeEditor";
import { Study } from "../data/study/Study";
import { Interval, Scheduler } from "../helpers/Scheduler";
import { forEach } from "@tiptap/core/dist/commands";


interface FilterEntry {
	title: string,
	dropdownView?: Vnode<any, any>,
	isActive: () => boolean
	disable: () => void
	enable?: () => void
}

/**
 * Note: Triggers are implemented so that each could hold MULTIPLE schedules, cues and actions.
 * But since we suspect that this will not be used often, and it is easier to grasp for configuration, we removed that functionality in the admin panel
 */
export class Content extends SectionContent {
	private readonly IOS_MAX_ALARM_COUNT = 55;
	private showCodeEditor: boolean = false;


	public static preLoad(sectionData: SectionData): Promise<any>[] {
		return [sectionData.getStudyPromise()]
	}

	constructor(sectionData: SectionData) {
		super(sectionData)
		this.getDynamic("questionnaireIndex", 0).addObserver(() => {
			const index = this.getDynamic("questionnaireIndex", 0).get()
			this.updateShowCodeEditor(index)
		})
		this.updateShowCodeEditor(0)
	}

	private updateShowCodeEditor(index: number) {
		const study = this.getStudyOrThrow()
		if (index >= study.questionnaires.get().length) {
			return false
		}
		this.showCodeEditor = study.questionnaires.get()[index].scriptFilter.get() != ""
	}

	public title(): string {
		return Lang.get("filter_and_trigger")
	}

	private removeActionTrigger(questionnaire: Questionnaire, index: number): void {
		questionnaire.actionTriggers.remove(index)
		window.location.hash = `${this.sectionData.getHash(this.sectionData.depth)}`
	}
	private copyActionTrigger(questionnaire: Questionnaire, actionTrigger: ActionTrigger, index: number): void {
		questionnaire.actionTriggers.addCopy(actionTrigger, index)
		this.newSection(`triggerEdit,qId:${questionnaire.internalId.get()},triggerI:${questionnaire.actionTriggers.get().length - 1}`)
	}

	private addSchedule(questionnaire: Questionnaire): void {
		questionnaire.actionTriggers.push({
			schedules: [{
				signalTimes: [{ startTimeOfDay: 0 }]
			}],
			actions: [{}]
		})
		this.newSection(`triggerEdit,qId:${questionnaire.internalId.get()},triggerI:${questionnaire.actionTriggers.get().length - 1}`)
	}

	private addEvent(questionnaire: Questionnaire): void {
		questionnaire.actionTriggers.push({
			eventTriggers: [{}],
			actions: [{}]
		})
		this.newSection(`triggerEdit,qId:${questionnaire.internalId.get()},triggerI:${questionnaire.actionTriggers.get().length - 1}`)
	}

	private getSchedule(actionTrigger: ActionTrigger): Schedule {
		return actionTrigger.schedules.get()[0]
	}
	private getEventTrigger(actionTrigger: ActionTrigger): EventTrigger {
		return actionTrigger.eventTriggers.get()[0]
	}


	private getScheduleTitle(schedule: Schedule): string {
		const midnight = getMidnightMillis(Date.now())
		const signaleTimes = schedule.signalTimes.get()

		if (signaleTimes.length == 0)
			return Lang.get("empty")
		else if (signaleTimes.length == 1 && !signaleTimes[0].random.get())
			return timeStampToTimeString(midnight + signaleTimes[0].startTimeOfDay.get())

		let lowest = Number.MAX_VALUE
		let highest = Number.MIN_VALUE
		let count = 0

		for (let signalTime of schedule.signalTimes.get()) {
			if (signalTime.startTimeOfDay.get() < lowest)
				lowest = signalTime.startTimeOfDay.get()

			if (signalTime.random.get()) {
				count += signalTime.frequency.get()
				if (signalTime.endTimeOfDay.get() > highest)
					highest = signalTime.endTimeOfDay.get()
			}
			else {
				++count
				if (signalTime.startTimeOfDay.get() > highest)
					highest = signalTime.startTimeOfDay.get()
			}
		}
		return Lang.get("x_times_between_y_and_z", count, timeStampToTimeString(midnight + lowest), timeStampToTimeString(midnight + highest))
	}

	private hasOverlapError(questionnaire: Questionnaire): boolean {
		if (!questionnaire.completableAtSpecificTime.get()) {
			return false
		}

		const filterInterval = new Interval(questionnaire.completableAtSpecificTimeStart.get(), questionnaire.completableAtSpecificTimeEnd.get())

		for (let actionTrigger of questionnaire.actionTriggers.get()) {
			const schedule = this.getSchedule(actionTrigger)
			if (schedule == null) {
				continue
			}
			for (let signalTime of schedule.signalTimes.get()) {
				const startTime = signalTime.startTimeOfDay.get()
				const endTime = signalTime.random.get() ? signalTime.endTimeOfDay.get() : signalTime.startTimeOfDay.get()
				const signalTimeInterval = new Interval(startTime, endTime)
				if (filterInterval.getOverlaps(signalTimeInterval).length == 0) {
					return true
				}
			}
		}

		return false
	}

	public getView(): Vnode<any, any> {
		const study = this.getStudyOrThrow()
		if (!study.questionnaires.get().length)
			return <div class="center spacingTop">{Lang.get("info_no_questionnaires_created")}</div>

		return TabBar(this.getDynamic("questionnaireIndex", 0), study.questionnaires.get().map((questionnaire) => {
			return {
				title: questionnaire.getTitle(),
				view: () => this.getQuestionnaireView(questionnaire, study)
			}
		}))
	}

	private getQuestionnaireView(questionnaire: Questionnaire, study: Study): Vnode<any, any> {
		const filterEntries = this.createFilterEntries(questionnaire)
		const totalCountScheduledAlarms = study.countScheduledAlarms()

		return <div class="spacingTop spacingBottom">
			{DashRow(
				DashElement(null, {
					content: this.getFilterView(filterEntries)
				}),
				DashElement(null, {
					content: this.getActionTriggerView(questionnaire)
				}),

				DropdownMenu("filterMenu",
					DashElement(null, {
						content:
							BtnCustom(m.trust(calendarSvg), undefined, Lang.get("add_filter")),
						small: true,
						showAsClickable: true
					}),
					() => this.getFilterDropdownView(filterEntries),
					{ connectedDropdowns: ["filterSubMenu"] }
				),
				DashElement("horizontal",
					{ content: BtnCustom(m.trust(schedulesSvg), undefined, Lang.get("add_schedule")), onclick: this.addSchedule.bind(this, questionnaire) },
					{ content: BtnCustom(m.trust(eventsSvg), undefined, Lang.get("add_event")), onclick: this.addEvent.bind(this, questionnaire) },
				),
			)}
			{(questionnaire.scriptFilter.get() != "" || this.showCodeEditor) && DashRow(
				DashElement("stretched", {
					content: <div>
						<div class="fakeLabel line">
							<small>{Lang.get("script_filter")}{NotCompatibleIcon("Web")}</small>
							{CodeEditor(questionnaire.scriptFilter)}
						</div>
					</div>
				})
			)}
			{this.hasOverlapError(questionnaire) && DashRow(
				DashElement("stretched", {
					content: <div>
						<small class="center"><div class="inlineIcon">{m.trust(warnSvg)}</div>{
							Lang.get(
								"warning_filter_schedules_no_overlap",
								(new TimeTransformer(false)).toAttribute(questionnaire.completableAtSpecificTimeStart.get()).toString(),
								(new TimeTransformer(false)).toAttribute(questionnaire.completableAtSpecificTimeEnd.get()).toString()
							)
						}</small>
					</div>
				})
			)}
			{study.publishedIOS && totalCountScheduledAlarms > this.IOS_MAX_ALARM_COUNT && DashRow(
				DashElement("stretched", {
					content: <div>
						<small class="center"><div class="inlineIcon">{m.trust(warnSvg)}</div>{Lang.get("ios_too_many_scheduled_alarms", totalCountScheduledAlarms, this.IOS_MAX_ALARM_COUNT)}</small>
					</div>
				})
			)}
		</div>
	}

	private getActionTriggerView(questionnaire: Questionnaire): Vnode<any, any> {
		return <div>
			<h2 class="center">
				{Lang.getWithColon("trigger")}
				{NotCompatibleIcon("Web")}
			</h2>
			{questionnaire.actionTriggers.get().map((actionTrigger, index) => {
				const schedule = this.getSchedule(actionTrigger)
				const eventTrigger = this.getEventTrigger(actionTrigger)
				return <div class="verticalPadding">
					{BtnCollection([
						BtnTrash(this.removeActionTrigger.bind(this, questionnaire, index)),
						BtnCopy(this.copyActionTrigger.bind(this, questionnaire, actionTrigger, index)),
						<a href={this.getUrl(`triggerEdit,qId:${questionnaire.internalId.get()},triggerI:${index}`)}>
							{schedule
								? BtnCustom(m.trust(schedulesSvg), undefined,
									this.getScheduleTitle(schedule)
								)
								: BtnCustom(m.trust(eventsSvg), undefined,
									`${eventTrigger.cueCode.get()}. ${Lang.get('after_x_seconds', eventTrigger.delaySec.get())}`
								)
							}
						</a>
					])}
				</div>
			})
			}</div>
	}


	private createFilterEntries(questionnaire: Questionnaire): FilterEntry[] {
		const study = this.getStudyOrThrow()
		const list: FilterEntry[] = [
			{
				title: questionnaire.durationStart.get() != 0
					? `${Lang.getWithColon("start_date")} ${new Date(questionnaire.durationStart.get()).toLocaleDateString()}`
					: Lang.get("start_date"),
				isActive: () => questionnaire.durationStart.get() != 0,
				dropdownView:
					<label class="noDesc">
						<small>{Lang.get("start_date")}</small>
						<input type="date" {...BindObservable(questionnaire.durationStart, DateTransformer)} />
					</label>,
				disable: () => questionnaire.durationStart.set(0)
			},
			{
				title: questionnaire.durationEnd.get() != 0
					? `${Lang.getWithColon("end_date")} ${new Date(questionnaire.durationEnd.get()).toLocaleDateString()}`
					: Lang.get("end_date"),
				isActive: () => questionnaire.durationEnd.get() != 0,
				dropdownView:
					<label class="noDesc">
						<small>{Lang.get("end_date")}</small>
						<input type="date" {...BindObservable(questionnaire.durationEnd, DateTransformer)} />
					</label>,
				disable: () => questionnaire.durationEnd.set(0)
			},
			{
				title: questionnaire.durationStartingAfterDays.get() != 0
					? `${Lang.getWithColon("activation")} ${Lang.get("after_x_days", questionnaire.durationStartingAfterDays.get())}`
					: Lang.get("activation_after"),
				isActive: () => questionnaire.durationStartingAfterDays.get() != 0,
				dropdownView:
					<label>
						<small>{Lang.get("activation_after")}</small>
						<input type="number" min="0" {...BindObservable(questionnaire.durationStartingAfterDays, new ConstrainedNumberTransformer(0, undefined))} />
						<span>{Lang.get("days")}</span>
						<small>{Lang.get("after_joining_study")}</small>
					</label>,
				disable: () => questionnaire.durationStartingAfterDays.set(0)
			},
			{
				title: questionnaire.durationPeriodDays.get() != 0
					? `${Lang.getWithColon("expiration")} ${Lang.get("after_x_days", questionnaire.durationPeriodDays.get())}`
					: Lang.get("expiration_after"),
				isActive: () => questionnaire.durationPeriodDays.get() != 0,
				dropdownView:
					<label>
						<small>{Lang.get("expiration_after")}</small>
						<input type="number" min="0" {...BindObservable(questionnaire.durationPeriodDays, new ConstrainedNumberTransformer(0, undefined))} />
						<span>{Lang.get("days")}</span>
						<small>{Lang.get("after_joining_study")}</small>
					</label>,
				disable: () => questionnaire.durationPeriodDays.set(0)
			},
			{
				title: Lang.get("questionnaires_can_only_be_completed_once"),
				isActive: () => questionnaire.completableOnce.get(),
				enable: () => questionnaire.completableOnce.set(true),
				disable: () => questionnaire.completableOnce.set(false)
			},
			{
				title: questionnaire.completableMinutesAfterNotification.get() != 0
					? `${Lang.get("questionnaires_can_only_be_completed_per_notification")} (${questionnaire.completableMinutesAfterNotification.get()} ${Lang.get("minutes")})`
					: Lang.get("questionnaires_can_only_be_completed_per_notification"),
				isActive: () => questionnaire.completableOncePerNotification.get(),
				dropdownView:
					<label>
						<span>{Lang.get("part_visibleFor")}</span>
						<input type="number" min="0" {...BindObservable(questionnaire.completableMinutesAfterNotification, new ConstrainedNumberTransformer(0, undefined))} />
						<span>{Lang.get("minutes")}</span>
						<small>{Lang.get("info_zero_disables_timeout")}</small>
					</label>,
				enable: () => questionnaire.completableOncePerNotification.set(true),
				disable: () => questionnaire.completableOncePerNotification.set(false)
			},
			{
				title: questionnaire.limitCompletionFrequency.get()
					? `${Lang.getWithColon("timeDistance_between_completion_of_questionnaire")} ${questionnaire.completionFrequencyMinutes.get()} ${Lang.get("minutes")}`
					: Lang.get("timeDistance_between_completion_of_questionnaire"),
				isActive: () => questionnaire.limitCompletionFrequency.get(),
				dropdownView:
					<label>
						<input type="number" min="0" {...BindObservable(questionnaire.completionFrequencyMinutes, new ConstrainedNumberTransformer(0, undefined))} />
						<span>{Lang.get("minutes")}</span>
					</label>,
				enable: () => questionnaire.limitCompletionFrequency.set(true),
				disable: () => questionnaire.limitCompletionFrequency.set(false)
			},
			{
				title: questionnaire.completableAtSpecificTime.get()
					? `${Lang.getWithColon("only_at_specific_time")} ${(new TimeTransformer(false)).toAttribute(questionnaire.completableAtSpecificTimeStart.get())} - ${(new TimeTransformer(false)).toAttribute(questionnaire.completableAtSpecificTimeEnd.get())}`
					: Lang.get("only_at_specific_time"),
				isActive: () => questionnaire.completableAtSpecificTime.get(),
				dropdownView:
					<div class="center">
						<label>
							<small>{Lang.getWithColon("from")}</small>
							<input type="time" {...BindObservable(questionnaire.completableAtSpecificTimeStart, new TimeTransformer())} />
						</label>
						<label>
							<small>{Lang.getWithColon("until")}</small>
							<input type="time" {...BindObservable(questionnaire.completableAtSpecificTimeEnd, new TimeTransformer())} />
						</label>
					</div>,
				enable: () => questionnaire.completableAtSpecificTime.set(true),
				disable: () => questionnaire.completableAtSpecificTime.set(false)
			},
			{
				title: Lang.get("script_filter"),
				isActive: () => questionnaire.scriptFilter.get() != "" || this.showCodeEditor,
				enable: () => this.showCodeEditor = true,
				disable: () => {
					questionnaire.scriptFilter.set("")
					this.showCodeEditor = false
				}
			}
		]
		if (study.randomGroups.get() > 1) {
			list.push({
				title: questionnaire.limitToGroup.get() != 0
					? `${Lang.getWithColon("group_availability")} ${questionnaire.limitToGroup.get()}`
					: Lang.get("group_availability"),
				isActive: () => questionnaire.limitToGroup.get() != 0,
				dropdownView:
					<select {...BindObservable(questionnaire.limitToGroup)}>
						<option value="0">{Lang.get('in_all_groups')}</option>
						{Array.from({ length: study.randomGroups.get() }).map((_, index) =>
							<option>{index + 1}</option>
						)}
					</select>,
				disable: () => questionnaire.limitToGroup.set(0)
			})
		}
		return list
	}

	private getFilterView(filterEntries: FilterEntry[]): Vnode<any, any> {
		return <div>
			<h2 class="center">{Lang.getWithColon("filter")}</h2>
			{filterEntries.map((entry) =>
				entry.isActive() &&
				<div class="line horizontal vAlignCenter">
					{BtnTrash(entry.disable.bind(this))}
					{this.getFilterEntryView(entry, (dropdown) => <span class={`${dropdown ? "clickable" : ""} smallText`}>{entry.title}</span>)}
				</div>
			)}

		</div>
	}

	private getFilterEntryView(entry: FilterEntry, clickElement: (dropdown: boolean) => Vnode<any, any>): Vnode<any, any> {
		return entry.dropdownView ?
			DropdownMenu("filterSubMenu",
				clickElement(true),
				(close) =>
					<div class="horizontal hAlignCenter">
						<div>{entry.dropdownView}</div>
						{BtnOk(() => {
							if (entry.enable)
								entry.enable()
							window.setTimeout(() => close(), 10)
						})}
					</div>,
				{ dontCenter: true }
			)
			: clickElement(false)
	}

	private getFilterDropdownView(filterEntries: FilterEntry[]): Vnode<any, any> {
		return <div>
			{filterEntries.map((entry) =>
				<div>{
					!entry.isActive() &&
					this.getFilterEntryView(entry, (dropdown) => dropdown || !entry.enable
						? BtnAdd(undefined, entry.title)
						: BtnAdd(entry.enable, entry.title)
					)
				}</div>
			)}
		</div>
	}
}