import {
    CompactPeoplePicker,
    IPersonaProps,
    Label,
    Stack,
} from '@fluentui/react';
import * as React from 'react';
import MainService from '../../../services/main-service';
import styles from './PeoplePicker.module.scss';

export interface IPeoplePickerProps {
    selectedUsers: IPersonaProps[];
    onUsersSelected: (users: IPersonaProps[]) => void;
}

export const PeoplePicker: React.FC<IPeoplePickerProps> = (props) => {
    const userService = React.useMemo(() => MainService.getUserService(), []);
    const [users, setUsers] = React.useState<IPersonaProps[]>([]);
    const selectedSet = React.useMemo(() => {
        const ids = props.selectedUsers.map((s) => s.id);
        return new Set<string>(ids);
    }, [props.selectedUsers]);
    const nonSelectedUsers = React.useMemo(() => {
        return users.filter((u) => !selectedSet.has(u.id));
    }, [selectedSet, users]);

    React.useEffect(() => {
        async function run(): Promise<void> {
            const userProps = await userService.getPersonaProps(false);
            setUsers(userProps);
        }
        run().catch((err) => console.error(err));
    }, []);

    return (
        <Stack className={styles.peoplePicker}>
            <Label htmlFor="ActionLogUsersPicker">Users</Label>
            <CompactPeoplePicker
                className={styles.picker}
                itemLimit={10}
                inputProps={{
                    id: 'ActionLogUsersPicker',
                    placeholder:
                        props.selectedUsers.length === 0 ? 'Everyone' : '',
                }}
                onResolveSuggestions={(filter: string) =>
                    nonSelectedUsers.filter((u) =>
                        u.text.toLowerCase().includes(filter.toLowerCase())
                    )
                }
                onEmptyResolveSuggestions={() => nonSelectedUsers}
                selectedItems={props.selectedUsers}
                onChange={props.onUsersSelected}
            />
        </Stack>
    );
};
