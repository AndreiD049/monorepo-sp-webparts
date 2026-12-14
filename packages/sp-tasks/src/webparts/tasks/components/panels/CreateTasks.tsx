import ITask, { TaskType, WeekDay } from '@service/sp-tasks/dist/models/ITask';
import { cloneDeep } from 'lodash';
import { DateTime } from 'luxon';
import {
    ActionButton,
    DatePicker,
    DefaultButton,
    Dropdown,
    Icon,
    IconButton,
    IDropdownOption,
    Label,
    MessageBar,
    MessageBarType,
    Position,
    PrimaryButton,
    Spinner,
    SpinnerSize,
    SpinButton,
    TextField,
    Toggle,
} from '@fluentui/react';
import * as React from 'react';
import { SPnotify } from 'sp-react-notifications';
import { closePanel, setPanelProperties } from '../../hooks/usePanel';
import GlobalContext from '../../utils/GlobalContext';
import { TimePicker } from '../time-picker/TimePicker';
import { UserPicker } from '../user-selector/UserPicker';
import styles from './CreateTasks.module.scss';

type NewTask = Partial<ITask & { AssignedToId: number }>;

interface ICreateTaskWrapper {
    /** Stable id, used as the React key and for element ids */
    id: number;
    task: NewTask;
    collapsed: boolean;
}

type TaskField =
    | 'Title'
    | 'AssignedToId'
    | 'WeeklyDays'
    | 'MonthlyDay'
    | 'Time'
    | 'ActiveFrom'
    | 'ActiveTo';

type TaskErrors = Partial<Record<TaskField, string>>;

const WEEK_DAYS: { day: WeekDay; short: string }[] = [
    { day: WeekDay.Mon, short: 'Mon' },
    { day: WeekDay.Tue, short: 'Tue' },
    { day: WeekDay.Wed, short: 'Wed' },
    { day: WeekDay.Thu, short: 'Thu' },
    { day: WeekDay.Fri, short: 'Fri' },
    { day: WeekDay.Sat, short: 'Sat' },
    { day: WeekDay.Sun, short: 'Sun' },
];

const TYPE_OPTIONS: IDropdownOption[] = [
    { key: TaskType.Daily, text: 'Every working day' },
    { key: TaskType.Weekly, text: 'Weekly, on chosen days' },
    { key: TaskType.Monthly, text: 'Monthly, on a chosen day' },
    { key: TaskType.Quarter, text: 'Quarterly, on the first day' },
];

/** Helper functions */
let nextWrapperId = 1;

const createBlankTask = (): ICreateTaskWrapper => {
    return {
        id: nextWrapperId++,
        collapsed: false,
        task: {
            Title: '',
            Description: '',
            Type: TaskType.Daily,
            ActiveFrom: DateTime.now().toISODate(),
            ActiveTo: DateTime.fromISO('2099-01-01').toISODate(),
            DaysDuration: 0,
            Time: DateTime.now().set({ hour: 9, minute: 0, second: 0, millisecond: 0 }).toISO(),
            AssignedToId: 0,
            Transferable: false,
            WeeklyDays: [],
        },
    };
};

const parseDate = (iso: string): DateTime | null => {
    if (!iso) return null;
    const dt = DateTime.fromISO(iso);
    return dt.isValid ? dt : null;
};

/**
 * Converts a stored ISO value to a local date for the date pickers.
 * `new Date('2024-01-31')` would be read as UTC midnight and can show the previous day,
 * luxon reads date-only values as local midnight.
 */
const toPickerDate = (iso: string): Date | undefined => {
    const dt = parseDate(iso);
    return dt ? dt.toJSDate() : undefined;
};

const formatPickerDate = (date?: Date): string => (date ? date.toLocaleDateString() : '');

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const joinWords = (words: string[]): string => {
    if (words.length <= 1) return words.join('');
    return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
};

export const validateTask = (task: NewTask): TaskErrors => {
    const errors: TaskErrors = {};
    if (!task.Title || task.Title.trim() === '') {
        errors.Title = 'Enter a title.';
    }
    if (!task.AssignedToId) {
        errors.AssignedToId = 'Choose who does this task.';
    }
    if (task.Type === TaskType.Weekly && (!task.WeeklyDays || task.WeeklyDays.length === 0)) {
        errors.WeeklyDays = 'Pick at least one day.';
    }
    if (
        task.Type === TaskType.Monthly &&
        (!task.MonthlyDay || task.MonthlyDay < 1 || task.MonthlyDay > 31)
    ) {
        errors.MonthlyDay = 'Enter a day between 1 and 31.';
    }
    if (!parseDate(task.Time)) {
        errors.Time = 'Choose a due time.';
    }
    const from = parseDate(task.ActiveFrom);
    const to = parseDate(task.ActiveTo);
    if (!from) {
        errors.ActiveFrom = 'Choose a start date.';
    }
    if (!to) {
        errors.ActiveTo = 'Choose an end date.';
    } else if (from && to.startOf('day') < from.startOf('day')) {
        errors.ActiveTo = 'The end date must be on or after the start date.';
    }
    return errors;
};

const errorCount = (errors: TaskErrors): number => Object.keys(errors).length;

/** Plain-language description of when the task happens */
export const describeSchedule = (task: NewTask): string => {
    let when: string;
    switch (task.Type) {
        case TaskType.Weekly: {
            const days = WEEK_DAYS.filter((d) => (task.WeeklyDays || []).indexOf(d.day) > -1).map(
                (d) => d.day as string
            );
            when = days.length > 0 ? `Every ${joinWords(days)}` : 'Weekly, no days picked yet';
            break;
        }
        case TaskType.Monthly:
            when = task.MonthlyDay ? `On day ${task.MonthlyDay} of every month` : 'Monthly';
            break;
        case TaskType.Quarter:
            when = 'On the first day of every quarter';
            break;
        default:
            when = 'Every working day';
    }
    const time = parseDate(task.Time);
    if (time) {
        when += `, due by ${time.toFormat('HH:mm')}`;
        if (task.DaysDuration > 0) {
            when += `, ${plural(task.DaysDuration, 'day')} later`;
        }
    }
    return when;
};
/** Helper functions */

const FieldError: React.FC<{ message?: string }> = ({ message }) => {
    if (!message) return null;
    return (
        <p role="alert" className={styles.fieldError}>
            {message}
        </p>
    );
};

interface ITaskCardProps {
    wrapper: ICreateTaskWrapper;
    index: number;
    errors: TaskErrors;
    showErrors: boolean;
    canDelete: boolean;
    autoFocus: boolean;
    disabled: boolean;
    onUpdate: (setter: (w: ICreateTaskWrapper) => void) => void;
    onCopy: () => void;
    onDelete: () => void;
}

const TaskCard: React.FC<ITaskCardProps> = ({
    wrapper,
    index,
    errors,
    showErrors,
    canDelete,
    autoFocus,
    disabled,
    onUpdate,
    onCopy,
    onDelete,
}) => {
    const { teamMembers, currentUser } = React.useContext(GlobalContext);
    const { task, id } = wrapper;
    const fieldId = (name: string): string => `sp-tasks-create-${id}-${name}`;
    const visibleErrors: TaskErrors = showErrors ? errors : {};
    const invalidCount = errorCount(visibleErrors);

    const assigneeName = React.useMemo(() => {
        if (!task.AssignedToId) return '';
        const users = [...(teamMembers?.All || []), currentUser].filter(Boolean);
        const user = users.find((u) => u.User.ID === task.AssignedToId);
        return user ? user.User.Title : '';
    }, [task.AssignedToId, teamMembers, currentUser]);

    const summary = [describeSchedule(task), assigneeName].filter(Boolean).join(' · ');

    const handleTypeChange = (_ev: unknown, opt?: IDropdownOption): void => {
        if (!opt) return;
        onUpdate((w) => {
            switch (opt.key) {
                case TaskType.Daily:
                    w.task.Transferable = false;
                    w.task.WeeklyDays = [];
                    w.task.MonthlyDay = null;
                    break;
                case TaskType.Weekly:
                    w.task.Transferable = true;
                    w.task.MonthlyDay = null;
                    break;
                case TaskType.Monthly:
                    w.task.Transferable = true;
                    w.task.WeeklyDays = [];
                    w.task.MonthlyDay = w.task.MonthlyDay || 1;
                    break;
                case TaskType.Quarter:
                    w.task.Transferable = true;
                    w.task.WeeklyDays = [];
                    w.task.MonthlyDay = null;
                    break;
            }
            w.task.Type = opt.key as TaskType;
        });
    };

    const toggleDay = (day: WeekDay) => () =>
        onUpdate((w) => {
            const current = w.task.WeeklyDays || [];
            // Keep the days in week order, whatever order they were clicked in
            w.task.WeeklyDays =
                current.indexOf(day) > -1
                    ? current.filter((d) => d !== day)
                    : WEEK_DAYS.map((d) => d.day).filter(
                          (d) => d === day || current.indexOf(d) > -1
                      );
        });

    const setMonthlyDay = (value: string): void => {
        const num = Number.parseInt(value, 10);
        onUpdate((w) => (w.task.MonthlyDay = Number.isNaN(num) ? null : num));
    };

    const cardClasses = [styles.card, invalidCount > 0 ? styles.cardInvalid : ''].join(' ');
    const bodyId = fieldId('body');
    const showTransferable = task.Type === TaskType.Weekly || task.Type === TaskType.Monthly;

    return (
        <section className={cardClasses} aria-labelledby={fieldId('heading')}>
            <div className={styles.cardHeader}>
                <IconButton
                    title={wrapper.collapsed ? 'Expand task' : 'Collapse task'}
                    ariaLabel={wrapper.collapsed ? 'Expand task' : 'Collapse task'}
                    aria-expanded={!wrapper.collapsed}
                    aria-controls={bodyId}
                    iconProps={{ iconName: wrapper.collapsed ? 'ChevronRight' : 'ChevronDown' }}
                    onClick={() => onUpdate((w) => (w.collapsed = !w.collapsed))}
                />
                <div className={styles.cardHeaderText}>
                    <h3 id={fieldId('heading')} className={styles.cardTitle}>
                        {index + 1}. {task.Title?.trim() || 'New task'}
                    </h3>
                    <div className={styles.cardSummary}>{summary}</div>
                </div>
                {invalidCount > 0 && (
                    <div className={styles.cardErrorBadge}>
                        <Icon iconName="Warning" aria-hidden />
                        {plural(invalidCount, 'field')} to fix
                    </div>
                )}
                <IconButton
                    title="Duplicate task"
                    ariaLabel="Duplicate task"
                    disabled={disabled}
                    onClick={onCopy}
                    iconProps={{ iconName: 'Copy' }}
                />
                <IconButton
                    title="Remove task"
                    ariaLabel="Remove task"
                    disabled={disabled || !canDelete}
                    onClick={onDelete}
                    iconProps={{ iconName: 'Delete' }}
                />
            </div>
            {!wrapper.collapsed && (
                <div id={bodyId} className={styles.cardBody}>
                    <div className={styles.fullWidth}>
                        <TextField
                            label="Title"
                            required
                            autoFocus={autoFocus}
                            autoComplete="off"
                            disabled={disabled}
                            value={task.Title}
                            errorMessage={visibleErrors.Title}
                            onChange={(_ev, newValue) => onUpdate((w) => (w.task.Title = newValue))}
                        />
                    </div>
                    <div className={styles.fullWidth}>
                        <TextField
                            label="Description"
                            autoAdjustHeight
                            autoComplete="off"
                            multiline
                            rows={2}
                            resizable={false}
                            disabled={disabled}
                            value={task.Description}
                            onChange={(_ev, newValue) =>
                                onUpdate((w) => (w.task.Description = newValue))
                            }
                        />
                    </div>
                    <div>
                        <UserPicker
                            label="Assigned to"
                            required
                            inputId={fieldId('assignee')}
                            selectedUserId={task.AssignedToId || 0}
                            onChange={(userId) =>
                                onUpdate((w) => (w.task.AssignedToId = userId || 0))
                            }
                        />
                        <FieldError message={visibleErrors.AssignedToId} />
                    </div>
                    <div>
                        <Dropdown
                            label="Repeats"
                            required
                            disabled={disabled}
                            options={TYPE_OPTIONS}
                            selectedKey={task.Type}
                            onChange={handleTypeChange}
                        />
                    </div>
                    {task.Type === TaskType.Weekly && (
                        <div className={styles.fullWidth}>
                            <Label id={fieldId('days-label')} required>
                                On these days
                            </Label>
                            <div
                                role="group"
                                aria-labelledby={fieldId('days-label')}
                                className={styles.dayButtons}
                            >
                                {WEEK_DAYS.map((d) => {
                                    const checked = (task.WeeklyDays || []).indexOf(d.day) > -1;
                                    return (
                                        <DefaultButton
                                            key={d.day}
                                            toggle
                                            checked={checked}
                                            primary={checked}
                                            disabled={disabled}
                                            ariaLabel={d.day}
                                            className={styles.dayButton}
                                            onClick={toggleDay(d.day)}
                                        >
                                            {d.short}
                                        </DefaultButton>
                                    );
                                })}
                            </div>
                            <FieldError message={visibleErrors.WeeklyDays} />
                        </div>
                    )}
                    {task.Type === TaskType.Monthly && (
                        <div>
                            <SpinButton
                                label="Day of the month"
                                labelPosition={Position.top}
                                min={1}
                                max={31}
                                step={1}
                                disabled={disabled}
                                value={task.MonthlyDay ? task.MonthlyDay.toString() : ''}
                                onChange={(_ev, newValue) => {
                                    if (newValue !== undefined) setMonthlyDay(newValue);
                                }}
                                styles={{ spinButtonWrapper: { maxWidth: 120 } }}
                            />
                            <FieldError message={visibleErrors.MonthlyDay} />
                        </div>
                    )}
                    {showTransferable && (
                        <div>
                            <Toggle
                                label="Transferable"
                                onText="Yes"
                                offText="No"
                                disabled={disabled}
                                checked={!!task.Transferable}
                                onChange={(_ev, checked) =>
                                    onUpdate((w) => (w.task.Transferable = !!checked))
                                }
                            />
                            <div className={styles.helpText}>
                                If it isn&apos;t finished on its day, it stays open on the following
                                days.
                            </div>
                        </div>
                    )}
                    <div className={styles.fullWidth}>
                        <Label id={fieldId('time-label')} required>
                            Due by
                        </Label>
                        <div role="group" aria-labelledby={fieldId('time-label')}>
                            <TimePicker
                                value={task.Time}
                                daysValue={task.DaysDuration}
                                disabled={disabled}
                                onDaysDelayChange={(n) =>
                                    onUpdate((w) => (w.task.DaysDuration = n))
                                }
                                onTimeChange={(t) => onUpdate((w) => (w.task.Time = t))}
                            />
                        </div>
                        <FieldError message={visibleErrors.Time} />
                    </div>
                    <div>
                        <DatePicker
                            label="Active from"
                            isRequired
                            disabled={disabled}
                            value={toPickerDate(task.ActiveFrom)}
                            formatDate={formatPickerDate}
                            onSelectDate={(date) =>
                                date && onUpdate((w) => (w.task.ActiveFrom = date.toISOString()))
                            }
                            textField={
                                visibleErrors.ActiveFrom
                                    ? { errorMessage: visibleErrors.ActiveFrom }
                                    : undefined
                            }
                        />
                    </div>
                    <div>
                        <DatePicker
                            label="Active to"
                            isRequired
                            disabled={disabled}
                            value={toPickerDate(task.ActiveTo)}
                            minDate={toPickerDate(task.ActiveFrom)}
                            formatDate={formatPickerDate}
                            onSelectDate={(date) =>
                                date && onUpdate((w) => (w.task.ActiveTo = date.toISOString()))
                            }
                            textField={
                                visibleErrors.ActiveTo
                                    ? { errorMessage: visibleErrors.ActiveTo }
                                    : undefined
                            }
                        />
                    </div>
                </div>
            )}
        </section>
    );
};

export const CreateTasks: React.FC = () => {
    const { TaskService } = React.useContext(GlobalContext);
    const firstTask = React.useMemo(createBlankTask, []);
    const [saveError, setSaveError] = React.useState('');
    const [showErrors, setShowErrors] = React.useState(false);
    const [saving, setSaving] = React.useState(false);
    const [focusId, setFocusId] = React.useState<number>(firstTask.id);
    const [createdTasks, setCreatedTasks] = React.useState<ICreateTaskWrapper[]>([firstTask]);

    const errorsById = React.useMemo(() => {
        const result: { [id: number]: TaskErrors } = {};
        createdTasks.forEach((w) => (result[w.id] = validateTask(w.task)));
        return result;
    }, [createdTasks]);

    const invalidTasks = createdTasks.filter((w) => errorCount(errorsById[w.id]) > 0).length;

    const handleAddNewTask = (): void => {
        const blank = createBlankTask();
        setFocusId(blank.id);
        setCreatedTasks((prev) => [...prev, blank]);
    };

    const handleUpdate = (id: number) => (setter: (w: ICreateTaskWrapper) => void) => {
        setCreatedTasks((prev) =>
            prev.map((w) => {
                if (w.id !== id) return w;
                const clone = cloneDeep(w);
                setter(clone);
                return clone;
            })
        );
    };

    const handleCopy = (id: number) => () => {
        const copyId = nextWrapperId++;
        setFocusId(copyId);
        setCreatedTasks((prev) => {
            const idx = prev.findIndex((w) => w.id === id);
            if (idx < 0) return prev;
            const clone = [...prev];
            clone.splice(idx + 1, 0, { ...cloneDeep(prev[idx]), id: copyId, collapsed: false });
            return clone;
        });
    };

    const handleDelete = (id: number) => () => {
        setCreatedTasks((prev) => (prev.length > 1 ? prev.filter((w) => w.id !== id) : prev));
    };

    const handleSave = async (): Promise<void> => {
        if (saving) return;
        setSaveError('');
        if (invalidTasks > 0) {
            setShowErrors(true);
            // Open every card that needs attention, so the fields to fix are visible
            setCreatedTasks((prev) =>
                prev.map((w) =>
                    w.collapsed && errorCount(errorsById[w.id]) > 0 ? { ...w, collapsed: false } : w
                )
            );
            return;
        }
        setSaving(true);
        try {
            await TaskService.createTasks(createdTasks.map((w) => w.task));
            closePanel('SP_TASKS');
            SPnotify({
                message: `${plural(createdTasks.length, 'task')} created`,
                messageType: MessageBarType.success,
            });
        } catch (err) {
            const details = err instanceof Error && err.message ? ` (${err.message})` : '';
            setSaveError(
                `The tasks couldn't be saved${details}. Your entries are still here, so you can try again.`
            );
            setSaving(false);
        }
    };

    /**
     * Set panel properties
     */
    React.useEffect(() => {
        setPanelProperties('SP_TASKS', {
            isFooterAtBottom: true,
            onRenderFooterContent: () => (
                <div className={styles.footer}>
                    <PrimaryButton disabled={saving} onClick={handleSave}>
                        {saving ? 'Creating…' : `Create ${plural(createdTasks.length, 'task')}`}
                    </PrimaryButton>
                    <DefaultButton disabled={saving} onClick={() => closePanel('SP_TASKS')}>
                        Cancel
                    </DefaultButton>
                    {saving && <Spinner size={SpinnerSize.small} ariaLive="polite" />}
                </div>
            ),
        });
    }, [createdTasks, saving]);

    return (
        <div className={styles.container}>
            {saveError && (
                <MessageBar
                    messageBarType={MessageBarType.error}
                    onDismiss={() => setSaveError('')}
                    dismissButtonAriaLabel="Close"
                >
                    {saveError}
                </MessageBar>
            )}
            {showErrors && invalidTasks > 0 && (
                <MessageBar messageBarType={MessageBarType.severeWarning}>
                    {invalidTasks === 1 ? '1 task needs' : `${invalidTasks} tasks need`} more
                    details. Fill in the fields marked in red.
                </MessageBar>
            )}
            {createdTasks.map((w, idx) => (
                <TaskCard
                    key={w.id}
                    wrapper={w}
                    index={idx}
                    errors={errorsById[w.id]}
                    showErrors={showErrors}
                    canDelete={createdTasks.length > 1}
                    autoFocus={w.id === focusId}
                    disabled={saving}
                    onCopy={handleCopy(w.id)}
                    onDelete={handleDelete(w.id)}
                    onUpdate={handleUpdate(w.id)}
                />
            ))}
            <ActionButton
                className={styles.addNewButton}
                disabled={saving}
                onClick={handleAddNewTask}
                iconProps={{ iconName: 'Add' }}
            >
                Add another task
            </ActionButton>
        </div>
    );
};
