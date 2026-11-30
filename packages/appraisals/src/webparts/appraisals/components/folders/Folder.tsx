import * as React from 'react';
import IUserFolder from './IFolder';
import styles from './Folders.module.scss';
import {
    IconButton,
    IPersonaProps,
    PersonaCoin,
    Text,
} from '@fluentui/react';
import { ISiteUserInfo } from 'sp-preset';
import ManageFolderService from './folder-service';
import UserContext from '../../utils/UserContext';
import DirectoryPeoplePicker, {
    IDirectoryPersona,
} from './DirectoryPeoplePicker';

export interface IFolderProps extends React.DOMAttributes<HTMLDivElement> {
    folder: IUserFolder;
    service: ManageFolderService;
    handleFolderUpdate: (id: number) => Promise<void>;
}

export function siteUserInfoToPersona(user: ISiteUserInfo) {
    return {
        id: user.Id.toString(),
        text: user.Title,
        secondaryText: user.Email,
        imageUrl: `/_layouts/15/userphoto.aspx?size=S&username=${user.Email}`,
    };
}

const Folder: React.FC<IFolderProps> = (props) => {
    const { properties } = React.useContext(UserContext);
    const [editable, setEditable] = React.useState<boolean>(false);
    const [saving, setSaving] = React.useState<boolean>(false);
    const [saveError, setSaveError] = React.useState('');
    const [selectedUsers, setSelectedUsers] = React.useState<IPersonaProps[]>(
        (props.folder.Users || []).map((user) => siteUserInfoToPersona(user))
    );

    React.useEffect(() => {
        if (!editable) {
            setSelectedUsers(
                (props.folder.Users || []).map((user) =>
                    siteUserInfoToPersona(user)
                )
            );
        }
    }, [props.folder.Users, editable]);

    const handleSave = async () => {
        setSaving(true);
        setSaveError('');

        try {
            const originalUsers = props.folder.Users || [];
            const originalEmails = new Set(
                originalUsers
                    .map((user) => user.Email?.toLowerCase())
                    .filter((email): email is string => Boolean(email))
            );
            const selectedEmails = new Set(
                selectedUsers
                    .map(
                        (item) =>
                            (item.secondaryText || item.id || '').toLowerCase()
                    )
                    .filter(Boolean)
            );

            const removed = originalUsers.filter(
                (user) =>
                    user.Email &&
                    !selectedEmails.has(user.Email.toLowerCase())
            );
            const added = selectedUsers.filter((item) => {
                const email = (
                    item.secondaryText ||
                    item.id ||
                    ''
                ).toLowerCase();
                return Boolean(email) && !originalEmails.has(email);
            });

            await Promise.all(
                removed.map((user) =>
                    props.service.removeUserFromFolder(
                        user.Id,
                        props.folder.Id
                    )
                )
            );
            await Promise.all(
                added.map((item) => {
                    const directoryUser = (item as IDirectoryPersona)
                        .directoryUser;
                    if (!directoryUser?.loginName) {
                        return Promise.resolve();
                    }
                    return props.service.ensureAndAssignUserToFolder(
                        directoryUser.loginName,
                        props.folder.Id,
                        properties.defaultFolderRole
                    );
                })
            );

            await props.handleFolderUpdate(props.folder.Id);
            setEditable(false);
        } catch (error) {
            setSaveError(
                error instanceof Error
                    ? error.message
                    : 'Failed to update folder access.'
            );
        } finally {
            setSaving(false);
        }
    };

    const userList = editable ? (
        <div>
            <DirectoryPeoplePicker
                selectedItems={selectedUsers}
                onChange={setSelectedUsers}
                disabled={saving}
            />
        </div>
    ) : (
        <div>
            {(props.folder.Users || []).map((user) => user.Title).join('; ')}
        </div>
    );

    const icon = (
        <IconButton
            iconProps={{ iconName: editable ? 'CheckMark' : 'Edit' }}
            disabled={saving}
            onClick={async () => {
                if (editable) {
                    await handleSave();
                } else {
                    setSaveError('');
                    setSelectedUsers(
                        (props.folder.Users || []).map((user) =>
                            siteUserInfoToPersona(user)
                        )
                    );
                    setEditable(true);
                }
            }}
        />
    );

    return (
        <div className={styles.folder}>
            <div className={styles.innerWrapper}>
                <PersonaCoin
                    className={styles.coin}
                    imageInitials={props.folder.Title.substring(0, 2)}
                    imageUrl={`/_layouts/15/userphoto.aspx?size=S&username=${props.folder.folderUser?.Email}`}
                />
                <div className={styles.content}>
                    <div className={styles.firstRow}>
                        <Text variant="mediumPlus" className={styles.userTitle}>
                            {props.folder.Title}
                        </Text>
                        {icon}
                    </div>
                    {userList}
                    {saveError && (
                        <Text variant="small" block>
                            {saveError}
                        </Text>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Folder;
