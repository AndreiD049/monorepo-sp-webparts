import { ActionType } from '@service/sp-cip/dist/services/action-service';
import {
    Calendar,
    DatePicker,
    DateRangeType,
    DayOfWeek,
    Dropdown,
    Panel,
    PanelType,
} from '@fluentui/react';
import * as React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    DIALOG_ID_ACTIONLOG_PANEL,
    SELECTED_USERS_KEY,
} from '../../utils/constants';
import { defaultCalendarStrings } from '../utils/defaultCalendarStrings';
import { ActionDropdown } from './ActionDropdown';
import { ActionLogTable } from './ActionLogTable';
import useWebStorage from 'use-web-storage-api';
import { PeoplePicker } from './PeoplePicker';
import { GlobalContext } from '../../utils/GlobalContext';
import MainService from '../../services/main-service';
import styles from './ActionLogPanel.module.scss';
import { Dialog } from 'sp-components';

export interface IActionLogPanelProps {
    // Props go here
}

export type ActionDropdownOption = ActionType | 'All';
type ActionLogPeriodType = 'Weekly' | 'Monthly';

const parseDateParam = (value: string | undefined): Date | undefined => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day
        ? date
        : undefined;
};

const formatDateParam = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
        2,
        '0'
    )}-${String(date.getDate()).padStart(2, '0')}`;

export const ActionLogPanel: React.FC<IActionLogPanelProps> = () => {
    const { teams } = React.useContext(GlobalContext);
    const userService = React.useMemo(() => MainService.getUserService(), []);
    const [selectedTeam, setSelectedTeam] = React.useState('All');
    const teamSelectionRequest = React.useRef(0);
    const [searchParams, setSearchParams] = useSearchParams();
    const [today] = React.useState(() => new Date());
    const dateParam = searchParams.get('date') ?? undefined;
    const selectedDate = React.useMemo(
        () => parseDateParam(dateParam) ?? today,
        [dateParam, today]
    );
    const periodType: ActionLogPeriodType =
        searchParams.get('type') === 'Monthly' ? 'Monthly' : 'Weekly';
    const { dateFrom, dateTo } = React.useMemo(() => {
        if (periodType === 'Monthly') {
            return {
                dateFrom: new Date(
                    selectedDate.getFullYear(),
                    selectedDate.getMonth(),
                    1
                ),
                dateTo: new Date(
                    selectedDate.getFullYear(),
                    selectedDate.getMonth() + 1,
                    0
                ),
            };
        }

        const dateFrom = new Date(
            selectedDate.getFullYear(),
            selectedDate.getMonth(),
            selectedDate.getDate()
        );
        const daysSinceMonday = (dateFrom.getDay() + 6) % 7;
        dateFrom.setDate(dateFrom.getDate() - daysSinceMonday);
        const dateTo = new Date(dateFrom);
        dateTo.setDate(dateTo.getDate() + 6);
        return { dateFrom, dateTo };
    }, [periodType, selectedDate]);
    const [action, setAction] = React.useState<ActionDropdownOption>('All');
    const [selectedUsers, setSelectedUsers] = useWebStorage([], {
        key: location.origin + SELECTED_USERS_KEY,
    });
    const handleTeamChange = (team: string): void => {
        const requestId = ++teamSelectionRequest.current;
        setSelectedTeam(team);
        if (team === 'All') {
            setSelectedUsers([]);
            return;
        }
        userService
            .getPersonaPropsForTeam(team)
            .then((members) => {
                if (teamSelectionRequest.current === requestId) {
                    setSelectedUsers(members);
                }
            })
            .catch((err) => console.error(err));
    };
    const handleUsersSelected = (users: typeof selectedUsers): void => {
        teamSelectionRequest.current++;
        setSelectedTeam('All');
        setSelectedUsers(users);
    };

    const navigate = useNavigate();
    const handleDismissPanel = React.useCallback(() => navigate('/'), []);
    const handlePeriodTypeChange = (type: ActionLogPeriodType): void => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('type', type);
        nextParams.set('date', formatDateParam(selectedDate));
        setSearchParams(nextParams, { replace: true });
    };
    const handleDateChange = (date: Date): void => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('type', periodType);
        nextParams.set('date', formatDateParam(date));
        setSearchParams(nextParams, { replace: true });
    };

    return (
        <Panel
            isOpen={true}
            onDismiss={handleDismissPanel}
            type={PanelType.large}
            isLightDismiss
            headerText="Action log"
        >
            <div className={styles.header}>
                <Dropdown
                    className={styles.headerDropdown}
                    label="Team"
                    selectedKey={selectedTeam}
                    onChange={(_ev, option) => {
                        if (option) handleTeamChange(String(option.key));
                    }}
                    options={[
                        { key: 'All', text: 'All' },
                        ...teams.map((team) => ({ key: team, text: team })),
                    ]}
                />
                <PeoplePicker
                    selectedUsers={selectedUsers}
                    onUsersSelected={handleUsersSelected}
                />
                <ActionDropdown
                    selectedAction={action}
                    onActionChange={(action) => setAction(action)}
                />
                <Dropdown
                    className={styles.headerDropdown}
                    label="Type"
                    selectedKey={periodType}
                    onChange={(_ev, option) => {
                        if (option)
                            handlePeriodTypeChange(
                                option.key as ActionLogPeriodType
                            );
                    }}
                    options={[
                        { key: 'Weekly', text: 'Weekly' },
                        { key: 'Monthly', text: 'Monthly' },
                    ]}
                />
                <DatePicker
                    label={periodType === 'Weekly' ? 'Week' : 'Month'}
                    allowTextInput
                    textField={{
                        value:
                            periodType === 'Monthly'
                                ? selectedDate.toLocaleDateString(undefined, {
                                      month: 'long',
                                      year: 'numeric',
                                  })
                                : `${dateFrom.toLocaleDateString()} - ${dateTo.toLocaleDateString()}`,
                    }}
                    calendarAs={(calendarProps) => (
                        <Calendar
                            {...calendarProps}
                            dateRangeType={
                                periodType === 'Weekly'
                                    ? DateRangeType.Week
                                    : DateRangeType.Month
                            }
                            value={selectedDate}
                            onSelectDate={(date) => {
                                handleDateChange(date);
                                calendarProps.onSelectDate?.(date);
                            }}
                            firstDayOfWeek={DayOfWeek.Monday}
                            showWeekNumbers={periodType === 'Weekly'}
                            strings={defaultCalendarStrings}
                        />
                    )}
                />
            </div>
            <div className={styles.body}>
                <ActionLogTable
                    selectedUsersIds={selectedUsers.map((u) => u.id)}
                    isUserFilterActive={
                        selectedTeam !== 'All' || selectedUsers.length > 0
                    }
                    dateFrom={dateFrom}
                    dateTo={dateTo}
                    action={action}
                />
            </div>
            <Dialog id={DIALOG_ID_ACTIONLOG_PANEL} />
        </Panel>
    );
};
