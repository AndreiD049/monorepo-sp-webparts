import {
    Panel,
    PanelType,
    PrimaryButton,
    SearchBox,
} from '@fluentui/react';
import * as React from 'react';
import UserContext from '../../utils/UserContext';
import Folder from './Folder';
import IUserFolder from './IFolder';
import styles from './Folders.module.scss';
import CreateUserDialog from './CreateUserDialog';

export interface ManageFoldersPanelProps {
    isOpen: boolean;
    setOpen: (val: boolean) => void;
}

const ManageFoldersPanel: React.FC<ManageFoldersPanelProps> = (props) => {
    const { canManageFolders, FolderService } = React.useContext(UserContext);
    const [folders, setFolders] = React.useState<IUserFolder[]>([]);
    const [searchValue, setSearchValue] = React.useState('');
    const [createUserOpen, setCreateUserOpen] = React.useState(false);

    /**
     * Folders filtered by user
     * Folders are filtered both by folder name and people who have access to this folder
     */
    const filteredFolders = React.useMemo(() => {
        const filter = searchValue.toLowerCase();
        return folders.filter((folder) => {
            if (folder.Title.toLowerCase().indexOf(filter) > -1) {
                return true;
            }
            for (let i = 0; i < folder.Users.length; i++) {
                const element = folder.Users[i];
                if (element.Title.toLowerCase().indexOf(filter) > -1) {
                    return true;
                }
            }
            return false;
        });
    }, [searchValue, folders]);

    React.useEffect(() => {
        async function run() {
            if (props.isOpen) {
                const folders = await FolderService.getUserFolders();
                setFolders(await FolderService.populateUserInfo(folders));
            }
        }
        run();
    }, [props.isOpen]);

    const handleFolderUpdate = async (id: number) => {
        const folder = await FolderService.getFolder(id);
        const userFolder = await FolderService.populateUserInfo([folder]);
        setFolders((prev) =>
            prev.map((prevFolder) =>
                prevFolder.Id === id ? userFolder[0] : prevFolder
            )
        );
    };

    const handleFolderCreated = async (id: number) => {
        const folder = await FolderService.getFolder(id);
        const userFolder = await FolderService.populateUserInfo([folder]);
        setFolders((prev) => [...prev, userFolder[0]]);
    };

    return (
        <>
            <Panel
                isLightDismiss
                isOpen={props.isOpen}
                type={PanelType.medium}
                onDismiss={() => props.setOpen(false)}
                headerText="Manage Folders"
            >
                {canManageFolders && (
                    <div className={styles.folders}>
                        <div className={styles.toolbar}>
                            <SearchBox
                                className={styles.search}
                                placeholder="Search..."
                                value={searchValue}
                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                onChange={(_evt: any, val: string) =>
                                    setSearchValue(val)
                                }
                            />
                            <PrimaryButton
                                text="Create new user"
                                iconProps={{ iconName: 'AddFriend' }}
                                onClick={() => setCreateUserOpen(true)}
                            />
                        </div>
                        {filteredFolders.map((folder) => (
                            <Folder
                                key={folder.Id}
                                folder={folder}
                                service={FolderService}
                                handleFolderUpdate={handleFolderUpdate}
                            />
                        ))}
                    </div>
                )}
            </Panel>
            {canManageFolders && (
                <CreateUserDialog
                    isOpen={createUserOpen}
                    onDismiss={() => setCreateUserOpen(false)}
                    folderService={FolderService}
                    onCreated={handleFolderCreated}
                />
            )}
        </>
    );
};

export default ManageFoldersPanel;
