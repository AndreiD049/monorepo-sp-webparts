import {
    CompactPeoplePicker,
    IPersonaProps,
    NormalPeoplePicker,
} from '@fluentui/react';
import * as React from 'react';
import UserService, { IDirectoryUser } from '../../dal/Users';

export interface IDirectoryPersona extends IPersonaProps {
    directoryUser: IDirectoryUser;
}

export interface IDirectoryPeoplePickerProps {
    pickerType?: 'compact' | 'normal';
    selectedItems: IPersonaProps[];
    onChange: (items: IPersonaProps[]) => void;
    disabled?: boolean;
    placeholder?: string;
    getTextFromItem?: (item: IPersonaProps) => string;
}

const DirectoryPeoplePicker: React.FC<IDirectoryPeoplePickerProps> = (
    props
) => {
    const [userService] = React.useState(() => new UserService());
    const searchTimer = React.useRef<number>();

    React.useEffect(
        () => () => {
            if (searchTimer.current) {
                window.clearTimeout(searchTimer.current);
            }
        },
        []
    );

    const resolveSuggestions = React.useCallback(
        (filter: string, selected: IPersonaProps[]): Promise<IPersonaProps[]> => {
            if (searchTimer.current) {
                window.clearTimeout(searchTimer.current);
            }

            if (filter.trim().length < 3) {
                return Promise.resolve([]);
            }

            return new Promise<IPersonaProps[]>((resolve) => {
                searchTimer.current = window.setTimeout(async () => {
                    try {
                        const selectedEmails = new Set(
                            selected
                                .map((item) =>
                                    (item.secondaryText || item.id || '')
                                        .toLowerCase()
                                )
                                .filter(Boolean)
                        );
                        const results =
                            await userService.searchDirectoryUsers(filter);
                        resolve(
                            results
                                .map(
                                    (user): IDirectoryPersona => ({
                                        id: user.email,
                                        text: user.title,
                                        secondaryText: user.email,
                                        imageUrl:
                                            `/_layouts/15/userphoto.aspx?size=S&username=${user.email}`,
                                        directoryUser: user,
                                    })
                                )
                                .filter(
                                    (user) =>
                                        !selectedEmails.has(
                                            (user.secondaryText || '')
                                                .toLowerCase()
                                        )
                                )
                        );
                    } catch {
                        resolve([]);
                    }
                }, 400);
            });
        },
        [userService]
    );

    const commonProps = {
        onResolveSuggestions: (filter: string, selected: IPersonaProps[]) =>
            resolveSuggestions(filter, selected),
        onEmptyResolveSuggestions: () => Promise.resolve([]),
        selectedItems: props.selectedItems,
        onChange: props.onChange,
        disabled: props.disabled,
        pickerSuggestionsProps: {
            suggestionsHeaderText: 'Users',
            noResultsFoundText:
                'Enter at least 3 characters to search by email',
        },
        inputProps: {
            placeholder: props.placeholder || 'Search user by email',
        },
        getTextFromItem: props.getTextFromItem,
    };

    if (props.pickerType === 'normal') {
        return <NormalPeoplePicker {...commonProps} />;
    }

    return <CompactPeoplePicker {...commonProps} />;
};

export default DirectoryPeoplePicker;
