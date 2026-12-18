export const SHARED_PASSWORDF='secret_sauce';
export const INVALID_PASSWORD='invalid_password';
export const INVALID_USERNAME='invalid_user';

export const LOGIN_ERRORS={

    mismatch:'Epic sadface: Username and password do not match any user in this service',
    usernameRequired:'Epic sadface: Username is required',
    passwordRequired:'Epic sadface: Password is required',
    lockedOUt:'Epic sadface: Sorry, this user has been locked out.',
} as const;


export type ExpectedLoginResult=
| {
    kind:'products',
    description:string
}
| {
    kind:'locked-out',
    description:string,
    errorMessage:string
};


export interface SwagLabsUser{
    username:string,
    password:string,
    expected:ExpectedLoginResult
}


export const SWAG_LABS_USERS=[
    {
        username:'standard_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'products',
            description:'Navigate to the /inventory.html and display the Products list'
        },
    },
    {
        username:'locked_out_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'locked-out',
            description:'Stay on the login page and display the locked-out error',
            errorMessage:'Epic sadface: Sorry, this user has been locked out.'
        },
    },
    {
        username:'problem_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'products',
            description:'Navigate to the /inventory.html and display the Products list'
        },
    },
    {
        username:'performance_glitch_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'products',
            description:'Navigate to the /inventory.html and display the Products list'
        },
    },
    {
        username:'error_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'products',
            description:'Navigate to the /inventory.html and display the Products list'
        },
    },
     {
        username:'visual_user',
        password:SHARED_PASSWORDF,
        expected:{
            kind:'products',
            description:'Navigate to the /inventory.html and display the Products list'
        },
    },


] as const satisfies readonly SwagLabsUser[];