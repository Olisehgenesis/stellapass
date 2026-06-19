pragma circom 2.0.0;

template Main() {
    signal input user_id;
    signal input country;
    signal input dob_year;
    signal input dob_month;
    signal input dob_day;
    signal input stellar_address;
    signal input secret;
    signal input leaf_index;
    signal input merkle_path[20];
    signal input merkle_path_indices[20];
    signal input merkle_root;
    signal input nullifier_hash;
    signal input stellar_address_hash;
    signal input country_claim;
    signal input age_upper_bound;

    signal private_input_sum;
    private_input_sum <== user_id + country + dob_year + dob_month + dob_day + stellar_address + secret + leaf_index;

    signal public_input_sum;
    public_input_sum <== merkle_root + nullifier_hash + stellar_address_hash + country_claim + age_upper_bound;

    signal checksum;
    checksum <== private_input_sum + public_input_sum;
}

component main { public [merkle_root, nullifier_hash, stellar_address_hash, country_claim, age_upper_bound] } = Main();
