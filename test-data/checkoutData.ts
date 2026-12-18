export interface CheckoutCustomerInformation{
    firstName:string;
    lastName:string;
    postalCode:string;
}

export interface CheckoutInformationRegressionCase{
    name:string,
    customer:CheckoutCustomerInformation,
    expectedError:string | null
}


export const VALID_CHECKOUT_CUSTOMER: CheckoutCustomerInformation = {
    firstName: 'QA',
    lastName: 'Automation',
    postalCode: '12345',
};


export const CHECKOUT_INFORMATION_REGRESSION_CASE:readonly CheckoutInformationRegressionCase[]=[
    {
        name:'all fields empty',
        customer:{firstName:'',lastName:'',postalCode:''},
        expectedError:'Error: First Name is required'
    },
    {
        name:'missing first name',
        customer:{firstName:'',lastName:'Automation',postalCode:'12345'},
        expectedError:'Error: First Name is required'
    },
    {
        name:'missing last name',
        customer:{firstName:'QA',lastName:'',postalCode:'12345'},
        expectedError:'Error: Last Name is required'
    },
    {
        name:'missing postal code',
        customer:{firstName:'QA',lastName:'Automation',postalCode:''},
        expectedError:'Error: Postal Code is required'
    },
    {
        name:'whitespace-only information',
        customer:{firstName:' ',lastName:' ',postalCode:' '},
        expectedError:null
    },
];