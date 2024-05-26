CREATE OR REPLACE TABLE `users` (
	`id` INT NOT NULL AUTO_INCREMENT UNIQUE,
	`name` VARCHAR(255) NOT NULL,
	`mail` VARCHAR(255) NOT NULL,
	`created_at` TIMESTAMP NOT NULL,
	`last_connection` TIMESTAMP NOT NULL,
	`password` VARCHAR(255) NOT NULL,
	PRIMARY KEY(`id`)
);

CREATE INDEX `mail_password_index`
ON `users` (`mail`, `password`);
CREATE OR REPLACE TABLE `groups` (
	`id` INT NOT NULL AUTO_INCREMENT UNIQUE,
	`name` VARCHAR(255) NOT NULL,
	PRIMARY KEY(`id`)
);
CREATE OR REPLACE TABLE `students` (
	`id` INT NOT NULL AUTO_INCREMENT UNIQUE,
	`name` VARCHAR(255) NOT NULL,
	`firstname` VARCHAR(255),
	`markerid` SMALLINT NOT NULL,
	PRIMARY KEY(`id`)
);
CREATE OR REPLACE TABLE `class_student_links` (
	`class_id` INT NOT NULL,
	`student_id` INT NOT NULL
);
CREATE OR REPLACE TABLE `user_group_link` (
	`user_id` INT NOT NULL,
	`group_id` INT NOT NULL
);
CREATE OR REPLACE TABLE `qcms` (
	`id` INT NOT NULL AUTO_INCREMENT UNIQUE,
	`title` VARCHAR(255) NOT NULL,
	PRIMARY KEY(`id`)
);
CREATE OR REPLACE TABLE `questions` (
	`id` INT NOT NULL AUTO_INCREMENT UNIQUE,
	`content` BLOB NOT NULL,
	PRIMARY KEY(`id`)
);
CREATE OR REPLACE TABLE `user_qcm_links` (
	`user_id` INT NOT NULL,
	`qcm_id` INT NOT NULL
);
CREATE OR REPLACE TABLE `qcm_question_links` (
	`qcm_id` INT NOT NULL,
	`question_id` INT NOT NULL
);
CREATE OR REPLACE TABLE `answers` (
	`question_id` INT NOT NULL,
	`student_id` INT NOT NULL,
	`value` VARCHAR(255),
	`isgood` BOOLEAN
);
ALTER TABLE `class_student_links`
ADD FOREIGN KEY(`class_id`) REFERENCES `groups`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `class_student_links`
ADD FOREIGN KEY(`student_id`) REFERENCES `students`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `groups`
ADD FOREIGN KEY(`id`) REFERENCES `user_group_link`(`group_id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `users`
ADD FOREIGN KEY(`id`) REFERENCES `user_group_link`(`user_id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `questions`
ADD FOREIGN KEY(`id`) REFERENCES `users`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `user_qcm_links`
ADD FOREIGN KEY(`qcm_id`) REFERENCES `qcms`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `qcm_question_links`
ADD FOREIGN KEY(`question_id`) REFERENCES `students`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `answers`
ADD FOREIGN KEY(`question_id`) REFERENCES `questions`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;
ALTER TABLE `answers`
ADD FOREIGN KEY(`student_id`) REFERENCES `students`(`id`)
ON UPDATE NO ACTION ON DELETE NO ACTION;