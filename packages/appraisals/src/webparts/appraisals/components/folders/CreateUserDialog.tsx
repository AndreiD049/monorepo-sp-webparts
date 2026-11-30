import {
    DefaultButton,
    Dialog,
    DialogFooter,
    DialogType,
    Dropdown,
    IDropdownOption,
    IPersonaProps,
    MessageBar,
    MessageBarType,
    PrimaryButton,
    Text,
    TextField,
} from '@fluentui/react';
import * as React from 'react';
import ManageFolderService from './folder-service';
import UserService from '../../dal/Users';
import GroupService, { IUserGroup } from '../../dal/Groups';
import UserContext from '../../utils/UserContext';
import DirectoryPeoplePicker, {
    IDirectoryPersona,
} from './DirectoryPeoplePicker';

interface ICreateUserDialogProps {
    isOpen: boolean;
    onDismiss: () => void;
    folderService: ManageFolderService;
    onCreated: (folderId: number) => void;
}

const CreateUserDialog: React.FC<ICreateUserDialogProps> = (props) => {
    const { properties } = React.useContext(UserContext);
    const [selectedUser, setSelectedUser] = React.useState<IDirectoryPersona[]>(
        []
    );
    const [groups, setGroups] = React.useState<IUserGroup[]>([]);
    const [selectedGroupId, setSelectedGroupId] = React.useState<number>();
    const [existingGroups, setExistingGroups] = React.useState<IUserGroup[]>(
        []
    );
    const [folderAccess, setFolderAccess] = React.useState<IPersonaProps[]>([]);
    const [folderExists, setFolderExists] = React.useState(false);
    const [checkingFolder, setCheckingFolder] = React.useState(false);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState('');
    const selectionVersion = React.useRef(0);

    const userService = React.useMemo(() => new UserService(), []);
    const groupService = React.useMemo(() => new GroupService(), []);

    React.useEffect(() => {
        if (props.isOpen) {
            groupService
                .getSiteGroups()
                .then(setGroups)
                .catch(() => setGroups([]));
        } else {
            setSelectedUser([]);
            setSelectedGroupId(undefined);
            setExistingGroups([]);
            setFolderAccess([]);
            setFolderExists(false);
            setCheckingFolder(false);
            setError('');
        }
    }, [props.isOpen]);

    React.useEffect(() => {
        const defaultGroupName = properties?.defaultGroup?.trim();
        if (
            !defaultGroupName ||
            !selectedUser.length ||
            checkingFolder ||
            existingGroups.length ||
            selectedGroupId !== undefined
        ) {
            return;
        }

        const defaultGroup = groups.find(
            (group) =>
                group.Title?.trim().toLowerCase() ===
                defaultGroupName.toLowerCase()
        );
        if (defaultGroup) {
            setSelectedGroupId(Number(defaultGroup.Id));
        }
    }, [
        properties?.defaultGroup,
        groups,
        selectedUser,
        existingGroups,
        checkingFolder,
        selectedGroupId,
    ]);

    const handleUserChange = async (items: IPersonaProps[]) => {
        const version = ++selectionVersion.current;
        setSelectedUser(items as IDirectoryPersona[]);
        setExistingGroups([]);
        setSelectedGroupId(undefined);
        setFolderExists(false);
        setError('');

        const selected = items[0] as IDirectoryPersona | undefined;
        if (!selected?.directoryUser) {
            setFolderAccess([]);
            setCheckingFolder(false);
            return;
        }

        setFolderAccess([selected]);
        setCheckingFolder(true);

        try {
            const [exists, siteUser] = await Promise.all([
                props.folderService.folderExists(selected.directoryUser.title),
                userService.getSiteUserByEmail(selected.directoryUser.email),
            ]);
            if (version !== selectionVersion.current) return;

            setFolderExists(exists);
            if (siteUser) {
                const memberships = await groupService.getUserSiteGroups(
                    selected.directoryUser.email
                );
                if (version === selectionVersion.current) {
                    setExistingGroups(memberships);
                }
            }
        } catch {
            if (version === selectionVersion.current) {
                setFolderExists(false);
                setError('Failed to check whether the folder already exists.');
            }
        } finally {
            if (version === selectionVersion.current) {
                setCheckingFolder(false);
            }
        }
    };

    const groupOptions = React.useMemo<IDropdownOption[]>(
        () =>
            groups.map((group) => ({
                key: group.Id,
                text: group.Title,
            })),
        [groups]
    );

    const handleCreate = async () => {
        const selected = selectedUser[0] as IDirectoryPersona | undefined;
        if (!selected?.directoryUser) {
            setError('Select a user.');
            return;
        }
        if (!existingGroups.length && selectedGroupId === undefined) {
            setError('Select a group.');
            return;
        }
        if (checkingFolder) return;
        if (folderExists) {
            setError('A folder for this user already exists.');
            return;
        }

        setLoading(true);
        setError('');
        try {
            const directoryUser = selected.directoryUser;
            const siteUser = await userService.getSiteUserByEmail(
                directoryUser.email
            );
            if (!siteUser) {
                await userService.ensureSiteUser(directoryUser.loginName);
                await groupService.addUserToGroup(
                    selectedGroupId,
                    directoryUser.loginName
                );
            }

            const folderId =
                await props.folderService.ensureAndCreateUserFolder(
                    directoryUser.title,
                    directoryUser.loginName,
                    folderAccess
                        .map(
                            (item) =>
                                (item as IDirectoryPersona).directoryUser
                                    ?.loginName
                        )
                        .filter((loginName): loginName is string =>
                            Boolean(loginName)
                        )
                );
            props.onCreated(folderId);
            props.onDismiss();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Failed to create the user.'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog
            hidden={!props.isOpen}
            onDismiss={props.onDismiss}
            dialogContentProps={{
                type: DialogType.normal,
                title: 'Create new user',
            }}
            minWidth={520}
        >
            <DirectoryPeoplePicker
                pickerType="normal"
                selectedItems={selectedUser}
                onChange={handleUserChange}
                getTextFromItem={(item) => item.text || ''}
                placeholder="Search user by email"
            />

            {existingGroups.length > 0 ? (
                <TextField
                    label="Group"
                    value={existingGroups
                        .map((group) => group.Title)
                        .join('; ')}
                    disabled
                />
            ) : (
                <Dropdown
                    label="Group"
                    placeholder="Select a group"
                    options={groupOptions}
                    selectedKey={selectedGroupId}
                    onChange={(_event, option) => {
                        if (option) setSelectedGroupId(Number(option.key));
                    }}
                    disabled={
                        !selectedUser.length || folderExists || checkingFolder
                    }
                />
            )}

            {folderExists && (
                <MessageBar
                    messageBarType={MessageBarType.error}
                    isMultiline={false}
                >
                    A folder for this user already exists.
                </MessageBar>
            )}

            <Text variant="medium" block>
                Folder access
            </Text>
            <DirectoryPeoplePicker
                selectedItems={folderAccess}
                onChange={(items) => setFolderAccess(items)}
                disabled={folderExists || checkingFolder}
                placeholder="Search user by email"
            />

            {error && (
                <TextField label="Error" value={error} readOnly multiline />
            )}

            <DialogFooter>
                <PrimaryButton
                    text={loading ? 'Creating...' : 'Create'}
                    disabled={
                        loading ||
                        checkingFolder ||
                        folderExists ||
                        !selectedUser.length ||
                        (!existingGroups.length &&
                            selectedGroupId === undefined)
                    }
                    onClick={handleCreate}
                />
                <DefaultButton
                    text="Cancel"
                    disabled={loading}
                    onClick={props.onDismiss}
                />
            </DialogFooter>
        </Dialog>
    );
};

export default CreateUserDialog;
